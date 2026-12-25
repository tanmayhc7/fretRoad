// fretRoad. Copyright (C) 2026 Tanmay Chandavarkar. GNU AGPL-3.0.
package io.github.tanmayhc7.fretroad

import android.content.res.AssetManager
import android.net.Uri
import android.webkit.WebResourceResponse
import java.io.ByteArrayInputStream
import java.io.IOException
import java.io.InputStream

/**
 * Serves the bundled web files from `https://appassets.androidplatform.net/...`, a name Google reserves for this.
 * An https origin lets the page use the microphone, and one stable origin keeps localStorage and IndexedDB.
 * Do not change the host after release: players would lose their saved progress.
 */
class WebFiles(private val assets: AssetManager) {
    fun isGame(uri: Uri) = uri.scheme == "https" && uri.host == HOST

    /** The file for a request, or null when the request is not for the game and should go to the network. */
    fun respond(uri: Uri): WebResourceResponse? {
        if (!isGame(uri)) return null
        val path = uri.path.orEmpty().trimStart('/').ifEmpty { "index.html" }
        return try {
            when (path) {
                "index.html" -> {
                    val page = assets.open("web/index.html").use { it.readBytes() }.decodeToString()
                    ok(path, page.replaceFirst("<head>", "<head><script src=\"/$SCRIPT\"></script>").byteInputStream())
                }
                SCRIPT -> ok(path, assets.open(SCRIPT))
                else -> ok(path, assets.open("web/$path"))
            }
        } catch (_: IOException) {
            WebResourceResponse("text/plain", "utf-8", 404, "Not Found", emptyMap(), ByteArrayInputStream(ByteArray(0)))
        }
    }

    private fun ok(path: String, data: InputStream): WebResourceResponse {
        val type = TYPES[path.substringAfterLast('.')] ?: "application/octet-stream"
        val text = type.startsWith("text/") || type.endsWith("xml") || type.endsWith("json")
        return WebResourceResponse(type, if (text) "utf-8" else null, 200, "OK", mapOf("Cache-Control" to "no-cache"), data)
    }

    companion object {
        private const val HOST = "appassets.androidplatform.net"
        private const val SCRIPT = "android.js"
        const val START = "https://$HOST/index.html"
        private val TYPES = mapOf(
            "html" to "text/html", "css" to "text/css", "js" to "text/javascript", "json" to "application/json",
            "svg" to "image/svg+xml", "png" to "image/png", "jpg" to "image/jpeg", "woff2" to "font/woff2", "txt" to "text/plain",
        )
    }
}
