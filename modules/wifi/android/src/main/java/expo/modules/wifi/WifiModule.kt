// SPDX-License-Identifier: AGPL-3.0-or-later
package expo.modules.wifi

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.wifi.WifiManager
import android.net.wifi.WifiNetworkSuggestion
import android.os.Build
import android.provider.Settings
import androidx.annotation.RequiresApi
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

class JoinWifiRecord : Record {
  @Field val ssid: String = ""
  @Field val password: String? = null
  /** "WPA" (WPA, WPA2 or WPA3 Personal), "WEP" or "nopass". */
  @Field val security: String = "nopass"
  @Field val hidden: Boolean = false
  /** WPA3-only (SAE). */
  @Field val wpa3: Boolean = false
}

class InvalidNetworkException(reason: String) :
  CodedException("ERR_WIFI_INVALID", "The network settings are not valid: $reason", null)

class JoinFailedException(reason: String) :
  CodedException("ERR_WIFI_FAILED", "Could not join the network: $reason", null)

class JoinBusyException :
  CodedException("ERR_WIFI_BUSY", "Another join request is still pending", null)

private const val REQUEST_ADD_NETWORKS = 0x5717

/**
 * Android 11+ asks the user to save the network (Settings.ACTION_WIFI_ADD_NETWORKS). Android 10
 * offers it as a network suggestion. Older versions and WEP resolve "unsupported", and the app
 * falls back to copying the password and opening Wi-Fi settings.
 */
class WifiModule : Module() {
  private var pending: Promise? = null

  private val context: Context
    get() = requireNotNull(appContext.reactContext) { "React context is not available" }

  override fun definition() = ModuleDefinition {
    Name("EverycodeWifi")

    AsyncFunction("joinWifi") { input: JoinWifiRecord, promise: Promise ->
      join(input, promise)
    }

    OnActivityResult { _, payload ->
      if (payload.requestCode != REQUEST_ADD_NETWORKS) return@OnActivityResult
      val promise = pending ?: return@OnActivityResult
      pending = null
      if (payload.resultCode != Activity.RESULT_OK) {
        promise.resolve("cancelled")
        return@OnActivityResult
      }
      val results = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        payload.data?.getIntegerArrayListExtra(Settings.EXTRA_WIFI_NETWORK_RESULT_LIST)
      } else {
        null
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R &&
        results?.firstOrNull() == Settings.ADD_WIFI_RESULT_ADD_OR_UPDATE_FAILED
      ) {
        promise.reject(JoinFailedException("the system could not save the network"))
      } else {
        promise.resolve("saved")
      }
    }

    OnDestroy {
      pending?.resolve("cancelled")
      pending = null
    }
  }

  private fun join(input: JoinWifiRecord, promise: Promise) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || input.security == "WEP") {
      // WifiNetworkSuggestion has no WEP, and older Androids have no way in for apps.
      promise.resolve("unsupported")
      return
    }
    if (pending != null) {
      promise.reject(JoinBusyException())
      return
    }
    val suggestion = try {
      suggestion(input)
    } catch (e: IllegalArgumentException) {
      promise.reject(InvalidNetworkException(e.message ?: "rejected by the system"))
      return
    } catch (e: IllegalStateException) {
      promise.reject(InvalidNetworkException(e.message ?: "rejected by the system"))
      return
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && addWithPanel(suggestion, promise)) return
    suggest(suggestion, promise)
  }

  @RequiresApi(Build.VERSION_CODES.Q)
  private fun suggestion(input: JoinWifiRecord): WifiNetworkSuggestion {
    if (input.ssid.isEmpty()) throw IllegalArgumentException("empty network name")
    val builder = WifiNetworkSuggestion.Builder()
      .setSsid(input.ssid)
      .setIsHiddenSsid(input.hidden)
    when (input.security) {
      "nopass" -> Unit
      "WPA" -> {
        val password = input.password
        if (password.isNullOrEmpty()) throw IllegalArgumentException("missing password")
        if (input.wpa3 && wifiManager()?.isWpa3SaeSupported == true) {
          builder.setWpa3Passphrase(password)
        } else {
          builder.setWpa2Passphrase(password)
        }
      }
      else -> throw IllegalArgumentException("unsupported security ${input.security}")
    }
    return builder.build()
  }

  /** The "Save this network?" sheet. False when this device has no such screen. */
  @RequiresApi(Build.VERSION_CODES.R)
  private fun addWithPanel(suggestion: WifiNetworkSuggestion, promise: Promise): Boolean {
    val activity = appContext.currentActivity ?: return false
    val intent = Intent(Settings.ACTION_WIFI_ADD_NETWORKS)
      .putParcelableArrayListExtra(Settings.EXTRA_WIFI_NETWORK_LIST, arrayListOf(suggestion))
    pending = promise
    return try {
      activity.startActivityForResult(intent, REQUEST_ADD_NETWORKS)
      true
    } catch (e: ActivityNotFoundException) {
      pending = null
      false
    }
  }

  /** Android 10: a network suggestion. The system asks the user once to allow them. */
  @RequiresApi(Build.VERSION_CODES.Q)
  private fun suggest(suggestion: WifiNetworkSuggestion, promise: Promise) {
    val manager = wifiManager()
    if (manager == null) {
      promise.resolve("unsupported")
      return
    }
    val status = try {
      manager.addNetworkSuggestions(listOf(suggestion))
    } catch (e: SecurityException) {
      promise.resolve("unsupported")
      return
    }
    when (status) {
      WifiManager.STATUS_NETWORK_SUGGESTIONS_SUCCESS,
      WifiManager.STATUS_NETWORK_SUGGESTIONS_ERROR_ADD_DUPLICATE -> promise.resolve("saved")
      WifiManager.STATUS_NETWORK_SUGGESTIONS_ERROR_APP_DISALLOWED -> promise.resolve("unsupported")
      else -> promise.reject(JoinFailedException("network suggestion status $status"))
    }
  }

  private fun wifiManager(): WifiManager? =
    context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
}
