// Config plugin for what other apps send Everycode on Android (src/share). expo-sharing hands an
// intent to JavaScript, but reads less than apps send, so MainActivity tidies it first:
//  - Opening the app from Recents after the system closed it repeats the intent that first
//    started it. That share was dealt with then, so the app opens as it does from its icon.
//  - A share, or a link, that arrives while Android is starting the app again after closing it in
//    the background comes to onNewIntent before JavaScript runs, and nobody there hears it.
//  - A shared .txt file, and styled text, are "text/plain" without the string expo-sharing wants.
const { withMainActivity } = require('expo/config-plugins');

const IMPORT = 'import android.content.Intent';
const SHARING_IMPORT = 'import expo.modules.sharing.SharingReactActivityLifecycleListener';

const ON_CREATE = '    intent?.let { intent = freshIntent(it, savedInstanceState != null) }';

const METHODS = `  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(readableShare(intent))
    // JavaScript that is still to start reads the activity's intent, and expo-sharing gets a
    // share ready there only when the activity is created.
    setIntent(Intent(intent))
    SharingReactActivityLifecycleListener(this).onCreate(this, null)
  }

  /** The intent to start with: not one from Recents that repeats a share already dealt with. */
  private fun freshIntent(intent: Intent, restored: Boolean): Intent {
    val again = restored || (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0
    val shared = when (intent.action) {
      Intent.ACTION_SEND, Intent.ACTION_SEND_MULTIPLE -> true
      Intent.ACTION_VIEW -> intent.scheme == "content"
      else -> false
    }
    return if (again && shared) Intent(Intent.ACTION_MAIN) else readableShare(intent)
  }

  /** A share as expo-sharing reads it: "text/plain" is a string, and every other type is a file. */
  private fun readableShare(intent: Intent): Intent {
    if (intent.action != Intent.ACTION_SEND || intent.type?.startsWith("text/") != true) return intent
    try {
      val text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT)
      val file = intent.hasExtra(Intent.EXTRA_STREAM)
      if (!text.isNullOrBlank() && (intent.type == "text/plain" || !file)) {
        intent.type = "text/plain"
        intent.putExtra(Intent.EXTRA_TEXT, text.toString())
      } else if (file && intent.type == "text/plain") {
        intent.type = "text/*"
      }
    } catch (e: RuntimeException) {
      // Extras this app cannot unpack: there is nothing to read.
    }
    return intent
  }
`;

/** Adds the code to the template's MainActivity.kt. Running it twice changes nothing more. */
function tidySharedIntents(source) {
  if (source.includes('fun freshIntent(')) return source;
  const edits = [
    [/^import android\.os\.Build$/m, (line) => `${IMPORT}\n${line}`],
    [
      /^import expo\.modules\.ReactActivityDelegateWrapper$/m,
      (line) => `${line}\n${SHARING_IMPORT}`,
    ],
    [/^ {4}super\.onCreate\(null\)$/m, (line) => `${ON_CREATE}\n${line}`],
    [/^}\s*$(?![\s\S])/m, () => `\n${METHODS}}\n`],
  ];
  return edits.reduce((code, [place, add]) => {
    if (!place.test(code)) throw new Error(`withSharedIntents: MainActivity.kt has no ${place}`);
    return code.replace(place, add);
  }, source);
}

module.exports = (config) =>
  withMainActivity(config, (cfg) => {
    cfg.modResults.contents = tidySharedIntents(cfg.modResults.contents);
    return cfg;
  });
module.exports.tidySharedIntents = tidySharedIntents;
