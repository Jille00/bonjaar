package com.jillevdt.bonjaar

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.net.Uri
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebStorage
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.net.toUri
import androidx.webkit.WebStorageCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import java.util.UUID
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.encodeToString
import kotlinx.serialization.serializer

@Composable
fun ShopScreen(model: YearModel, session: YearModel.Stage.Shop) {
    var page by remember { mutableStateOf<ShopPage?>(null) }
    var host by remember { mutableStateOf("") }
    val progress = model.progress

    // Goes back inside the shop first. While reading, people have to choose Stop.
    BackHandler { if (progress == null && page?.goBack() != true) model.goHome() }

    Column(Modifier.fillMaxSize().background(Vla).safeDrawingPadding()) {
        Box(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp), contentAlignment = Alignment.Center) {
            LinkButton("Stop", Modifier.align(Alignment.CenterStart), Type.body.copy(fontWeight = Type.title3Bold.fontWeight), underline = false, onClick = model::goHome)
            // Shown so that people can check where they enter their password.
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                SymbolIcon(Symbol.LOCK, 16.dp)
                Text(host.ifEmpty { "Laden" }, style = Type.subheadlineBold)
            }
        }
        // A page may draw outside of its own space otherwise, over the address.
        Box(Modifier.weight(1f).fillMaxWidth().clipToBounds()) {
            // Stays on screen underneath: the script runs in this page.
            AndroidView(
                factory = { context ->
                    ShopPage(context, session, { host = it }) { model.report(session, it) }.also { page = it }.view
                },
                modifier = Modifier.fillMaxSize(),
                onRelease = { page?.close() },
            )
            if (progress != null) ProgressScreen(progress)
        }
    }
}

@Composable
private fun ProgressScreen(progress: Double) {
    val view = LocalView.current
    // The scan stops when the phone locks itself.
    DisposableEffect(view) {
        view.keepScreenOn = true
        onDispose { view.keepScreenOn = false }
    }
    Box(Modifier.fillMaxSize().background(Vla).pointerInput(Unit) { detectTapGestures {} }, contentAlignment = Alignment.CenterStart) {
        Column(Modifier.verticalScroll(rememberScrollState()).padding(24.dp), Arrangement.spacedBy(24.dp)) {
            Sign("Je bonnen worden gescand", 84)
            Box(
                Modifier
                    .fillMaxWidth()
                    .height(12.dp)
                    .clip(CircleShape)
                    .background(Aubergine.copy(alpha = 0.15f))
                    .semantics { progressBarRangeInfo = ProgressBarRangeInfo(progress.toFloat(), 0f..1f) },
            ) { Box(Modifier.fillMaxWidth(progress.toFloat().coerceIn(0f, 1f)).fillMaxHeight().background(Aubergine)) }
            Note("Met 200 bonnen duurt dit ongeveer een minuut. Houd de app open. Stopt het halverwege, dan ga je later gewoon verder.")
        }
    }
}

/** Shows ah.nl, waits for the visitor to log in there, and then runs collect.js in the page. */
@SuppressLint("SetJavaScriptEnabled")
private class ShopPage(
    private val context: Context,
    private val session: YearModel.Stage.Shop,
    private val onHost: (String) -> Unit,
    private val onEvent: (CollectEvent) -> Unit,
) {
    private var collecting = false
    private var closed = false

    /** Receipts that arrived in a shape that we don't know. */
    private var unreadable = 0

    /** Only our own scripts know it, so other scripts in the page can't send us receipts. */
    private val secret = UUID.randomUUID().toString()

    val view = WebView(context)

    init {
        view.layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        view.settings.javaScriptEnabled = true
        view.settings.domStorageEnabled = true
        view.settings.allowFileAccess = false
        view.settings.allowContentAccess = false
        view.webViewClient = Client()
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(view, CHANNEL, setOf("https://$SHOP")) { _, message, _, isMainFrame, _ ->
                if (isMainFrame) message.data?.let(::receive)
            }
            // The login never outlives this screen. The app may have been stopped before it could forget the last one.
            forget { if (!closed) view.loadUrl("https://$SHOP/mijn") }
        } else {
            onEvent(CollectEvent.Failed(CollectProblem.STATISTICS))
        }
    }

    fun goBack(): Boolean = (!collecting && view.canGoBack()).also { if (it) view.goBack() }

    fun close() {
        closed = true
        view.stopLoading()
        view.destroy()
        forget {}
    }

    /** Removes the login and everything else that the shop saved on this phone. */
    private fun forget(then: () -> Unit) {
        CookieManager.getInstance().removeAllCookies {
            CookieManager.getInstance().flush()
            if (WebViewFeature.isFeatureSupported(WebViewFeature.DELETE_BROWSING_DATA)) {
                WebStorageCompat.deleteBrowsingData(WebStorage.getInstance(), then)
            } else {
                WebStorage.getInstance().deleteAllData()
                then()
            }
        }
    }

    private inner class Client : WebViewClient() {
        // The app is for logging in, not for browsing: the page itself can't leave ah.nl.
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
            // Leaving the page would stop the import.
            request.isForMainFrame && (collecting || !isShop(request.url))

        override fun onPageStarted(view: WebView, url: String, favicon: Bitmap?) {
            val address = url.toUri()
            // Not every way to another page asks first.
            if (!isShop(address)) return view.stopLoading()
            onHost(address.host.orEmpty())
            // Leaving or reloading the page stops the script, so the visitor has to know.
            if (collecting) fail()
        }

        override fun doUpdateVisitedHistory(view: WebView, url: String, isReload: Boolean) {
            onHost(url.toUri().host.orEmpty())
        }

        override fun onPageFinished(view: WebView, url: String) {
            if (!collecting && url.toUri().host == SHOP) checkLogin()
        }

        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
            if (request.isForMainFrame) fail()
        }

        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            fail()
            return true
        }
    }

    private fun isShop(address: Uri): Boolean {
        val host = address.host ?: return false
        return address.scheme == "https" && (host == "ah.nl" || host.endsWith(".ah.nl"))
    }

    private fun fail() {
        if (!closed) onEvent(CollectEvent.Failed(CollectProblem.UNAVAILABLE))
    }

    /** Sends a message as text, because that's what the channel takes. */
    private val send = "(message) => $CHANNEL.postMessage(JSON.stringify({ secret: \"$secret\", ...message }))"

    private fun checkLogin() {
        val query = "query FetchPosReceipts { posReceiptsPage(pagination: { offset: 0, limit: 1 }) { posReceipts { id } } }"
        view.evaluateJavascript(
            """
            (async (send) => {
              const response = await fetch("/gql", {
                method: "POST",
                credentials: "same-origin",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ query: "$query" }),
              });
              if (response.ok && (await response.json()).data?.posReceiptsPage) send({ type: "login" });
            })($send).catch(() => {});
            0;
            """,
            null,
        )
    }

    /** collect.js talks to the Chrome extension APIs, so it gets small stand-ins for the two it uses. */
    private fun collect() {
        collecting = true
        onEvent(CollectEvent.Progress(0.0))
        val script = context.assets.open("collect.js").use { it.readBytes().decodeToString() }
        view.evaluateJavascript(
            """
            ((chrome) => {
            $script
            })({
              storage: { local: { get: async () => ({ savedIds: ${json.encodeToString(session.savedIds)}, productIds: ${session.productIds} }) } },
              runtime: { sendMessage: $send },
            });
            0;
            """,
            null,
        )
    }

    private fun receive(text: String) {
        val message = runCatching { json.parseToJsonElement(text) as JsonObject }.getOrNull() ?: return
        if (closed || message.text("secret") != secret) return
        val type = message.text("type")
        if (type == "login") {
            if (!collecting) collect()
            return
        }
        if (!collecting) return
        when (type) {
            "progress" -> onEvent(CollectEvent.Progress((message["progress"] as? JsonPrimitive)?.doubleOrNull ?: 0.0))
            "failed" -> onEvent(
                CollectEvent.Failed(
                    CollectProblem.entries.find { it.name.lowercase() == message.text("code") } ?: CollectProblem.UNAVAILABLE,
                ),
            )
            "batch" -> {
                val raw = message["receipts"] as? JsonArray ?: return fail()
                val receipts = decodeEach<SavedReceipt>(raw)
                unreadable += raw.size - receipts.size
                onEvent(CollectEvent.Batch(receipts))
            }
            // Only the map needs these, so the import goes on without them.
            "stores" -> decode<Map<String, SavedReceipt.Store>>(message["stores"])?.let { onEvent(CollectEvent.Stores(it)) }
            // Only Mijn data needs these, so the import goes on without them.
            "products" -> (message["products"] as? JsonArray)?.let { onEvent(CollectEvent.Products(decodeEach(it))) }
            "done" -> {
                val missing = ((message["payload"] as? JsonObject)?.get("missing") as? JsonPrimitive)?.intOrNull ?: 0
                onEvent(CollectEvent.Done(missing + unreadable))
            }
        }
    }

    private fun JsonObject.text(key: String) = (this[key] as? JsonPrimitive)?.contentOrNull

    /** One by one, so that a strange one doesn't hold back the others. */
    private inline fun <reified Value> decodeEach(list: JsonArray): List<Value> = list.mapNotNull { decode<Value>(it) }

    private inline fun <reified Value> decode(raw: JsonElement?): Value? =
        raw?.let { runCatching { json.decodeFromJsonElement(serializer<Value>(), it) }.getOrNull() }

    private companion object {
        const val SHOP = "www.ah.nl"
        const val CHANNEL = "bonjaar"
    }
}
