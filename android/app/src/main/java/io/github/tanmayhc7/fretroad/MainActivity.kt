// fretRoad. Copyright (C) 2026 Tanmay Chandavarkar. GNU AGPL-3.0.
package io.github.tanmayhc7.fretroad

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.DocumentsContract
import android.util.Base64
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewTreeObserver
import android.view.WindowInsets
import android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
import android.webkit.JavascriptInterface
import android.webkit.JsPromptResult
import android.webkit.MimeTypeMap
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.Toast
import android.window.OnBackInvokedDispatcher

/**
 * Hosts the game and supplies what the browser would normally provide:
 * mic permission, file picking and saving, dialogs, external links and the Back button.
 */
class MainActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var files: WebFiles
    private val main = Handler(Looper.getMainLooper())

    private var ready = false
    private var micRequest: PermissionRequest? = null
    private var picked: ValueCallback<Array<Uri>>? = null
    private var toSave: Pair<String, ByteArray>? = null

    @SuppressLint("SetJavaScriptEnabled") // The page is the game itself, bundled in the app.
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        files = WebFiles(assets)
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
        web = WebView(this)
        web.setBackgroundColor(getColor(R.color.night))
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            allowContentAccess = false
        }
        web.addJavascriptInterface(Bridge(), "FretRoadAndroid")
        web.webViewClient = Client()
        web.webChromeClient = Chrome()

        val frame = FrameLayout(this)
        frame.setBackgroundColor(getColor(R.color.night))
        frame.addView(web, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        setContentView(frame)
        web.requestFocus() // without it the first tap on a text box only focuses the page and brings no keyboard
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            // Keep the page clear of the status bar, the camera cutout, the gesture bar and the keyboard.
            window.setDecorFitsSystemWindows(false)
            frame.setOnApplyWindowInsetsListener { view, insets ->
                val i = insets.getInsets(
                    WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout() or WindowInsets.Type.ime(),
                )
                view.setPadding(i.left, i.top, i.right, i.bottom)
                WindowInsets.CONSUMED
            }
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            onBackInvokedDispatcher.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, ::goBack)
        }
        holdSplash(frame)
        if (state == null || web.restoreState(state) == null) web.loadUrl(WebFiles.START)
    }

    /** Leaves the launch screen up until the game has drawn, or three seconds have passed. */
    private fun holdSplash(frame: FrameLayout) {
        main.postDelayed({ ready = true }, 3000)
        frame.viewTreeObserver.addOnPreDrawListener(object : ViewTreeObserver.OnPreDrawListener {
            override fun onPreDraw(): Boolean {
                if (ready) frame.viewTreeObserver.removeOnPreDrawListener(this)
                return ready
            }
        })
    }

    override fun onSaveInstanceState(state: Bundle) {
        super.onSaveInstanceState(state)
        web.saveState(state)
    }

    // Start and stop, not resume and pause: the page is still in view behind Android's microphone question.

    override fun onStart() {
        super.onStart()
        web.onResume()
    }

    override fun onStop() {
        web.onPause()
        super.onStop()
    }

    override fun onResume() {
        super.onResume()
        keepAwake()
    }

    override fun onPause() {
        main.removeCallbacks(letSleep)
        super.onPause()
    }

    override fun onDestroy() {
        main.removeCallbacksAndMessages(null)
        web.destroy()
        super.onDestroy()
    }

    // Both hands are on the guitar, so the screen stays on for a while after the last touch.

    private val letSleep = Runnable { window.clearFlags(FLAG_KEEP_SCREEN_ON) }

    private fun keepAwake() {
        window.addFlags(FLAG_KEEP_SCREEN_ON)
        main.removeCallbacks(letSleep)
        main.postDelayed(letSleep, AWAKE_MS)
    }

    override fun onUserInteraction() {
        super.onUserInteraction()
        keepAwake()
    }

    // Back

    /** Closes what is open, then goes back a page. On the map it leaves the app, which stays ready in the background. */
    private fun goBack() {
        web.evaluateJavascript("window.fretroadBack ? fretroadBack() : 'home'") { answer ->
            when (answer) {
                "\"closed\"" -> Unit
                "\"page\"" -> if (web.canGoBack()) web.goBack() else web.loadUrl(WebFiles.START + "#map")
                else -> moveTaskToBack(true)
            }
        }
    }

    @Deprecated("Used before Android 13")
    @SuppressLint("GestureBackNavigation")
    override fun onBackPressed() = goBack()

    // Links

    private fun openOutside(uri: Uri) {
        if (uri.scheme?.lowercase() !in setOf("http", "https", "mailto")) return
        try {
            startActivity(Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE))
        } catch (_: ActivityNotFoundException) {
            toast(R.string.cannot_open)
        }
    }

    private fun toast(text: Int) = Toast.makeText(this, text, Toast.LENGTH_LONG).show()

    private inner class Client : WebViewClient() {
        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest) = files.respond(request.url)

        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            if (files.isGame(request.url)) return false
            if (request.isForMainFrame) openOutside(request.url)
            return true
        }

        override fun onPageFinished(view: WebView, url: String) {
            view.postVisualStateCallback(0, object : WebView.VisualStateCallback() {
                override fun onComplete(id: Long) { ready = true }
            })
        }

        /** Android can end the page's process to free memory. Start the screen again instead of crashing. */
        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            recreate()
            return true
        }
    }

    private inner class Chrome : WebChromeClient() {
        override fun onPermissionRequest(request: PermissionRequest) {
            val mic = arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE)
            if (!files.isGame(request.origin) || !request.resources.contentEquals(mic)) return request.deny()
            if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                return request.grant(mic)
            }
            micRequest?.deny()
            micRequest = request
            requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), MIC)
        }

        override fun onPermissionRequestCanceled(request: PermissionRequest) {
            if (micRequest == request) micRequest = null
        }

        override fun onShowFileChooser(
            view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams,
        ): Boolean {
            picked?.onReceiveValue(null)
            picked = callback
            val pick = Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
            // Extensions such as .cho have no type Android knows. Then show every file and let the game check it.
            val types = params.acceptTypes.flatMap { it.split(',') }.map { it.trim() }.filter { it.isNotEmpty() }
                .map { if (it.startsWith('.')) MimeTypeMap.getSingleton().getMimeTypeFromExtension(it.drop(1)) else it }
            if (types.isNotEmpty() && null !in types) pick.putExtra(Intent.EXTRA_MIME_TYPES, types.filterNotNull().distinct().toTypedArray())
            try {
                startActivityForResult(pick, PICK)
            } catch (_: ActivityNotFoundException) {
                picked = null
                toast(R.string.cannot_open)
                return false
            }
            return true
        }

        /** Renaming a player. The web view's own version of this dialog shows the page's address. */
        override fun onJsPrompt(view: WebView, url: String, message: String, value: String?, result: JsPromptResult): Boolean {
            val field = EditText(this@MainActivity).apply { setText(value); setSingleLine(); selectAll() }
            val side = (20 * resources.displayMetrics.density).toInt()
            AlertDialog.Builder(this@MainActivity).setTitle(message)
                .setView(FrameLayout(this@MainActivity).apply { setPadding(side, 0, side, 0); addView(field) })
                .setPositiveButton(R.string.ok) { _, _ -> result.confirm(field.text.toString()) }
                .setNegativeButton(R.string.cancel) { _, _ -> result.cancel() }
                .setOnCancelListener { result.cancel() }
                .show()
            return true
        }
    }

    override fun onRequestPermissionsResult(code: Int, permissions: Array<String>, results: IntArray) {
        super.onRequestPermissionsResult(code, permissions, results)
        if (code != MIC) return
        val request = micRequest ?: return
        micRequest = null
        if (results.firstOrNull() == PackageManager.PERMISSION_GRANTED) {
            request.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
        } else {
            request.deny()
            // After a second "no" Android stops asking, so say where the switch is.
            if (!shouldShowRequestPermissionRationale(Manifest.permission.RECORD_AUDIO)) toast(R.string.mic_blocked)
        }
    }

    // Saving files: the progress backup and the practice calendar event

    /** Called by assets/android.js. Runs on a background thread. */
    private inner class Bridge {
        @JavascriptInterface
        fun save(name: String, type: String, base64: String) {
            val data = Base64.decode(base64, Base64.DEFAULT)
            val mime = type.substringBefore(';').ifEmpty { "application/octet-stream" }
            runOnUiThread {
                toSave = mime to data
                val create = Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType(mime).putExtra(Intent.EXTRA_TITLE, name)
                try {
                    startActivityForResult(create, SAVE)
                } catch (_: ActivityNotFoundException) {
                    toSave = null
                    toast(R.string.cannot_save)
                }
            }
        }
    }

    @Deprecated("The replacement needs a library this app does without")
    override fun onActivityResult(code: Int, result: Int, data: Intent?) {
        super.onActivityResult(code, result, data)
        val uri = data?.data.takeIf { result == RESULT_OK }
        when (code) {
            PICK -> {
                picked?.onReceiveValue(uri?.let { arrayOf(it) })
                picked = null
            }
            SAVE -> {
                val file = toSave
                toSave = null
                if (uri != null) write(uri, file)
            }
        }
    }

    private fun write(uri: Uri, file: Pair<String, ByteArray>?) {
        val done = file != null && runCatching {
            contentResolver.openOutputStream(uri, "wt")!!.use { it.write(file.second) }
        }.isSuccess
        if (!done) {
            // Do not leave an empty file behind that looks like a backup.
            runCatching { DocumentsContract.deleteDocument(contentResolver, uri) }
            toast(R.string.cannot_save)
        } else if (file.first == "text/calendar") {
            // Go straight on to adding the event.
            val open = Intent(Intent.ACTION_VIEW).setDataAndType(uri, file.first).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            try { startActivity(open) } catch (_: ActivityNotFoundException) { toast(R.string.cannot_open) }
        }
    }

    private companion object {
        const val MIC = 1
        const val PICK = 2
        const val SAVE = 3
        const val AWAKE_MS = 10 * 60 * 1000L
    }
}
