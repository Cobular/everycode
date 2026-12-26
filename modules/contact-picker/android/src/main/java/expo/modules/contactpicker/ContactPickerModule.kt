// SPDX-License-Identifier: AGPL-3.0-or-later
package expo.modules.contactpicker

import android.Manifest
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.ContactsContract
import android.provider.ContactsContract.CommonDataKinds
import android.provider.ContactsContract.Data
import android.provider.ContactsPickerSessionContract
import androidx.annotation.RequiresApi
import expo.modules.interfaces.permissions.Permissions
import expo.modules.interfaces.permissions.PermissionsResponseListener
import expo.modules.interfaces.permissions.PermissionsStatus
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.launch

class ContactsDeniedException :
  CodedException("ERR_CONTACT_PICKER_DENIED", "Contacts access was denied", null)

class PickerBusyException :
  CodedException("ERR_CONTACT_PICKER_BUSY", "Another contact picker is still open", null)

class PickerFailedException(reason: String, cause: Throwable? = null) :
  CodedException("ERR_CONTACT_PICKER_FAILED", "Could not pick a contact: $reason", cause)

private const val REQUEST_CONTACT = 0x4350
private const val REQUEST_VALUE = 0x4351

/** What goes in a code. Not the photo or the note: the Android 17 picker has no notes. */
private val CONTACT_KINDS = arrayListOf(
  CommonDataKinds.StructuredName.CONTENT_ITEM_TYPE,
  CommonDataKinds.Organization.CONTENT_ITEM_TYPE,
  CommonDataKinds.Phone.CONTENT_ITEM_TYPE,
  CommonDataKinds.Email.CONTENT_ITEM_TYPE,
  CommonDataKinds.StructuredPostal.CONTENT_ITEM_TYPE,
  CommonDataKinds.Website.CONTENT_ITEM_TYPE,
  CommonDataKinds.Event.CONTENT_ITEM_TYPE
)

private val COLUMNS = arrayOf(
  Data.MIMETYPE,
  Data.DISPLAY_NAME_PRIMARY,
  Data.IS_SUPER_PRIMARY,
  Data.DATA1,
  Data.DATA2,
  Data.DATA3,
  Data.DATA4,
  Data.DATA5,
  Data.DATA6,
  Data.DATA7,
  Data.DATA8,
  Data.DATA9,
  Data.DATA10
)

/**
 * Android 17+ has a picker that hands over the fields the app names, of the contact or the number
 * that is picked, without a permission. Before it, ACTION_PICK gives access to one number or
 * address, but only to the name and photo of a whole contact: reading the rest of that contact
 * needs READ_CONTACTS, which is asked for once a contact is picked.
 */
class ContactPickerModule : Module() {
  private var pending: Promise? = null

  private val context: Context
    get() = requireNotNull(appContext.reactContext) { "React context is not available" }

  private val permissions: Permissions
    get() = appContext.permissions ?: throw PickerFailedException("no permissions module")

  override fun definition() = ModuleDefinition {
    Name("EverycodeContactPicker")

    AsyncFunction("getAccess") { promise: Promise ->
      if (hasSystemPicker()) {
        promise.resolve(mapOf("granted" to true))
      } else {
        Permissions.getPermissionsWithPermissionsManager(
          permissions,
          promise,
          Manifest.permission.READ_CONTACTS
        )
      }
    }

    AsyncFunction("pickContact") { promise: Promise ->
      val intent = if (hasSystemPicker()) {
        systemPicker(CONTACT_KINDS)
      } else {
        Intent(Intent.ACTION_PICK).setType(ContactsContract.Contacts.CONTENT_TYPE)
      }
      open(intent, REQUEST_CONTACT, promise)
    }

    AsyncFunction("pickContactValue") { kind: String, promise: Promise ->
      val phone = kind == "phone"
      val intent = if (hasSystemPicker()) {
        systemPicker(
          arrayListOf(
            if (phone) CommonDataKinds.Phone.CONTENT_ITEM_TYPE
            else CommonDataKinds.Email.CONTENT_ITEM_TYPE
          )
        )
      } else {
        Intent(Intent.ACTION_PICK).setType(
          if (phone) CommonDataKinds.Phone.CONTENT_TYPE else CommonDataKinds.Email.CONTENT_TYPE
        )
      }
      open(intent, REQUEST_VALUE, promise)
    }

    OnActivityResult { _, payload ->
      if (payload.requestCode != REQUEST_CONTACT && payload.requestCode != REQUEST_VALUE) {
        return@OnActivityResult
      }
      val promise = pending ?: return@OnActivityResult
      pending = null
      val picked = payload.data?.data
      when {
        payload.resultCode != Activity.RESULT_OK || picked == null -> promise.resolve(null)
        payload.requestCode == REQUEST_VALUE -> read(promise) {
          rows(picked, arrayOf(Data.DATA1)).firstNotNullOfOrNull { it[Data.DATA1] }
        }
        hasSystemPicker() -> read(promise) { rows(picked, COLUMNS) }
        else -> readWithAccess(picked, promise)
      }
    }

    OnDestroy {
      pending?.resolve(null)
      pending = null
    }
  }

  private fun hasSystemPicker() = Build.VERSION.SDK_INT >= Build.VERSION_CODES.CINNAMON_BUN

  /** Android 17's picker, for one contact. It hands over only the kinds of data named here. */
  @RequiresApi(Build.VERSION_CODES.CINNAMON_BUN)
  private fun systemPicker(kinds: ArrayList<String>) =
    Intent(ContactsPickerSessionContract.ACTION_PICK_CONTACTS)
      .putExtra(Intent.EXTRA_USE_SYSTEM_CONTACTS_PICKER, true)
      .putStringArrayListExtra(
        ContactsPickerSessionContract.EXTRA_PICK_CONTACTS_REQUESTED_DATA_FIELDS,
        kinds
      )

  private fun open(intent: Intent, requestCode: Int, promise: Promise) {
    if (pending != null) {
      promise.reject(PickerBusyException())
      return
    }
    val activity = appContext.currentActivity
    if (activity == null) {
      promise.reject(PickerFailedException("no activity"))
      return
    }
    pending = promise
    try {
      activity.startActivityForResult(intent, requestCode)
    } catch (e: ActivityNotFoundException) {
      pending = null
      promise.reject(PickerFailedException("this device has no contacts app", e))
    }
  }

  /** Android 16 and older: asks for READ_CONTACTS, then reads the picked contact and no other. */
  private fun readWithAccess(contact: Uri, promise: Promise) {
    val answered = PermissionsResponseListener { response ->
      if (response[Manifest.permission.READ_CONTACTS]?.status != PermissionsStatus.GRANTED) {
        promise.reject(ContactsDeniedException())
      } else {
        read(promise) {
          rows(
            Uri.withAppendedPath(contact, ContactsContract.Contacts.Data.CONTENT_DIRECTORY),
            COLUMNS,
            "${Data.MIMETYPE} IN (${CONTACT_KINDS.joinToString { "?" }})",
            CONTACT_KINDS.toTypedArray()
          )
        }
      }
    }
    try {
      permissions.askForPermissions(answered, Manifest.permission.READ_CONTACTS)
    } catch (e: CodedException) {
      promise.reject(e)
    }
  }

  private fun read(promise: Promise, query: () -> Any?) {
    appContext.backgroundCoroutineScope.launch {
      try {
        promise.resolve(query())
      } catch (e: Exception) {
        promise.reject(PickerFailedException(e.message ?: "the contact could not be read", e))
      }
    }
  }

  /** The Android 17 picker's result takes no selection. */
  private fun rows(
    uri: Uri,
    columns: Array<String>,
    selection: String? = null,
    arguments: Array<String>? = null
  ): List<Map<String, String?>> {
    val cursor = context.contentResolver.query(uri, columns, selection, arguments, null)
      ?: throw PickerFailedException("the contacts provider did not answer")
    return cursor.use {
      buildList {
        while (it.moveToNext()) {
          add(
            columns.associateWith { column ->
              val index = it.getColumnIndex(column)
              if (index < 0) null else it.getString(index)
            }
          )
        }
      }
    }
  }
}
