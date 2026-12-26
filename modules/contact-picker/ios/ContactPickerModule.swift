// SPDX-License-Identifier: AGPL-3.0-or-later

import Contacts
import ContactsUI
import ExpoModulesCore

final class PickerBusyException: Exception, @unchecked Sendable {
  override var code: String { "ERR_CONTACT_PICKER_BUSY" }
  override var reason: String { "Another contact picker is still open" }
}

final class PickerFailedException: GenericException<String>, @unchecked Sendable {
  override var code: String { "ERR_CONTACT_PICKER_FAILED" }
  override var reason: String { "Could not pick a contact: \(param)" }
}

/// CNContactPickerViewController runs outside the app and hands over only what is picked, so it
/// needs no Contacts access.
public class ContactPickerModule: Module {
  /// The picker holds its delegate weakly.
  private var delegate: PickerDelegate?

  public func definition() -> ModuleDefinition {
    Name("EverycodeContactPicker")

    AsyncFunction("pickContact") { (promise: Promise) in
      try self.present(CNContactPickerViewController(), ContactDelegate(promise))
    }
    .runOnQueue(.main)

    AsyncFunction("pickContactValue") { (kind: String, promise: Promise) in
      let key = kind == "phone" ? CNContactPhoneNumbersKey : CNContactEmailAddressesKey
      let picker = CNContactPickerViewController()
      picker.displayedPropertyKeys = [key]
      picker.predicateForEnablingContact = NSPredicate(format: "\(key).@count > 0")
      // One number is picked with its contact. With several, the contact opens to choose one.
      picker.predicateForSelectionOfContact = NSPredicate(format: "\(key).@count == 1")
      picker.predicateForSelectionOfProperty = NSPredicate(format: "key == %@", key)
      try self.present(picker, ValueDelegate(promise, key: key))
    }
    .runOnQueue(.main)
  }

  private func present(_ picker: CNContactPickerViewController, _ delegate: PickerDelegate) throws {
    if self.delegate != nil {
      throw PickerBusyException()
    }
    guard let parent = appContext?.utilities?.currentViewController() else {
      throw PickerFailedException("no view controller")
    }
    self.delegate = delegate
    delegate.onSettled = { [weak self] in self?.delegate = nil }
    picker.delegate = delegate
    parent.present(picker, animated: true)
    // Swiping the sheet away is a cancel too.
    picker.presentationController?.delegate = delegate
  }
}

/// Settles the promise once. Which `didSelect` a delegate has changes what the picker lets people
/// pick, so each kind of pick has its own class.
class PickerDelegate: NSObject, CNContactPickerDelegate, UIAdaptivePresentationControllerDelegate {
  private var promise: Promise?
  var onSettled: (() -> Void)?

  init(_ promise: Promise) {
    self.promise = promise
  }

  func settle(_ result: Result<String?, Error>) {
    guard let promise else { return }
    self.promise = nil
    switch result {
    case .success(let value):
      promise.resolve(value)
    case .failure(let error):
      promise.reject(PickerFailedException(error.localizedDescription))
    }
    onSettled?()
  }

  func contactPickerDidCancel(_ picker: CNContactPickerViewController) {
    settle(.success(nil))
  }

  func presentationControllerDidDismiss(_ presentationController: UIPresentationController) {
    settle(.success(nil))
  }
}

final class ContactDelegate: PickerDelegate {
  func contactPicker(_ picker: CNContactPickerViewController, didSelect contact: CNContact) {
    settle(Result { try Self.vCard(contact) })
  }

  /// The contact without its photo, and without its note, which needs an entitlement to read.
  private static func vCard(_ picked: CNContact) throws -> String? {
    let contact = CNMutableContact()
    func copy(_ key: String, _ assign: () -> Void) {
      if picked.isKeyAvailable(key) { assign() }
    }
    copy(CNContactTypeKey) { contact.contactType = picked.contactType }
    copy(CNContactNamePrefixKey) { contact.namePrefix = picked.namePrefix }
    copy(CNContactGivenNameKey) { contact.givenName = picked.givenName }
    copy(CNContactMiddleNameKey) { contact.middleName = picked.middleName }
    copy(CNContactFamilyNameKey) { contact.familyName = picked.familyName }
    copy(CNContactNameSuffixKey) { contact.nameSuffix = picked.nameSuffix }
    copy(CNContactOrganizationNameKey) { contact.organizationName = picked.organizationName }
    copy(CNContactDepartmentNameKey) { contact.departmentName = picked.departmentName }
    copy(CNContactJobTitleKey) { contact.jobTitle = picked.jobTitle }
    copy(CNContactPhoneNumbersKey) { contact.phoneNumbers = picked.phoneNumbers }
    copy(CNContactEmailAddressesKey) { contact.emailAddresses = picked.emailAddresses }
    copy(CNContactPostalAddressesKey) { contact.postalAddresses = picked.postalAddresses }
    copy(CNContactUrlAddressesKey) { contact.urlAddresses = picked.urlAddresses }
    copy(CNContactBirthdayKey) { contact.birthday = picked.birthday }
    let data = try CNContactVCardSerialization.data(with: [contact])
    return String(data: data, encoding: .utf8)
  }
}

final class ValueDelegate: PickerDelegate {
  private let key: String

  init(_ promise: Promise, key: String) {
    self.key = key
    super.init(promise)
  }

  /// A contact with one number or address.
  func contactPicker(_ picker: CNContactPickerViewController, didSelect contact: CNContact) {
    guard contact.isKeyAvailable(key) else {
      settle(.success(nil))
      return
    }
    let value =
      key == CNContactPhoneNumbersKey
      ? contact.phoneNumbers.first?.value.stringValue
      : contact.emailAddresses.first.map { $0.value as String }
    settle(.success(value))
  }

  func contactPicker(
    _ picker: CNContactPickerViewController, didSelect contactProperty: CNContactProperty
  ) {
    let number = contactProperty.value as? CNPhoneNumber
    settle(.success(number?.stringValue ?? contactProperty.value as? String))
  }
}
