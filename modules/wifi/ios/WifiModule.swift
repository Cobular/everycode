// SPDX-License-Identifier: AGPL-3.0-or-later

import ExpoModulesCore
import NetworkExtension

struct JoinWifiRecord: Record {
  @Field var ssid: String = ""
  @Field var password: String?
  /// "WPA" (WPA, WPA2 or WPA3 Personal), "WEP" or "nopass".
  @Field var security: String = "nopass"
  @Field var hidden: Bool = false
  /// WPA3-only (SAE). iOS picks the protocol itself, so this is Android's concern.
  @Field var wpa3: Bool = false
}

final class InvalidNetworkException: GenericException<String>, @unchecked Sendable {
  override var code: String { "ERR_WIFI_INVALID" }
  override var reason: String { "The network settings are not valid: \(param)" }
}

final class JoinFailedException: GenericException<String>, @unchecked Sendable {
  override var code: String { "ERR_WIFI_FAILED" }
  override var reason: String { "Could not join the network: \(param)" }
}

final class JoinBusyException: Exception, @unchecked Sendable {
  override var code: String { "ERR_WIFI_BUSY" }
  override var reason: String { "Another join request is still pending" }
}

/// Joins the network through NEHotspotConfigurationManager. iOS shows its own "Join?" alert.
/// Needs the com.apple.developer.networking.HotspotConfiguration entitlement (app.plugin.js).
public class WifiModule: Module {
  public func definition() -> ModuleDefinition {
    Name("EverycodeWifi")

    AsyncFunction("joinWifi") { (input: JoinWifiRecord, promise: Promise) in
      let configuration = try Self.configuration(for: input)
      NEHotspotConfigurationManager.shared.apply(configuration) { error in
        Self.settle(promise, error: error)
      }
    }
    .runOnQueue(.main)
  }

  private static func configuration(for input: JoinWifiRecord) throws -> NEHotspotConfiguration {
    if input.ssid.isEmpty {
      throw InvalidNetworkException("empty network name")
    }
    let configuration: NEHotspotConfiguration
    switch input.security {
    case "nopass":
      configuration = NEHotspotConfiguration(ssid: input.ssid)
    case "WPA", "WEP":
      guard let password = input.password, !password.isEmpty else {
        throw InvalidNetworkException("missing password")
      }
      configuration = NEHotspotConfiguration(
        ssid: input.ssid,
        passphrase: password,
        isWEP: input.security == "WEP"
      )
    default:
      throw InvalidNetworkException("unsupported security \(input.security)")
    }
    configuration.hidden = input.hidden
    // Keep the network, like joining it in Settings.
    configuration.joinOnce = false
    return configuration
  }

  /// apply() reports success once iOS has the configuration; it does not report a wrong
  /// password or a network out of range.
  private static func settle(_ promise: Promise, error: Error?) {
    guard let error = error as NSError? else {
      promise.resolve("joined")
      return
    }
    guard error.domain == NEHotspotConfigurationErrorDomain,
      let code = NEHotspotConfigurationError(rawValue: error.code)
    else {
      promise.reject(JoinFailedException(error.localizedDescription))
      return
    }
    switch code {
    case .alreadyAssociated:
      promise.resolve("joined")
    case .userDenied:
      promise.resolve("cancelled")
    case .pending:
      promise.reject(JoinBusyException())
    case .invalid, .invalidSSID, .invalidWPAPassphrase, .invalidWEPPassphrase,
      .invalidEAPSettings, .invalidHS20Settings, .invalidHS20DomainName, .invalidSSIDPrefix:
      promise.reject(InvalidNetworkException(error.localizedDescription))
    default:
      promise.reject(JoinFailedException(error.localizedDescription))
    }
  }
}
