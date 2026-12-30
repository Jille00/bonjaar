package com.jillevdt.bonjaar

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.lightColorScheme
import androidx.compose.material3.SheetValue
import androidx.compose.material3.rememberBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.layout.WindowInsets
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    private val model by viewModels<YearModel>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // The app always has the same colours, also when the phone is dark.
        val bars = SystemBarStyle.light(android.graphics.Color.TRANSPARENT, android.graphics.Color.TRANSPARENT)
        enableEdgeToEdge(bars, bars)
        setContent {
            MaterialTheme(
                lightColorScheme(
                    primary = Aubergine, onPrimary = Melk, background = Vla, onBackground = Aubergine,
                    surface = Melk, onSurface = Aubergine, surfaceContainer = Melk,
                ),
            ) {
                Colored(Aubergine) { Root(model) }
            }
        }
    }

    override fun onResume() {
        super.onResume()
        model.unlock()
    }
}

@Composable
private fun Root(model: YearModel) {
    when (val stage = model.stage) {
        YearModel.Stage.Home -> when {
            !model.isLoaded -> Box(Modifier.fillMaxSize().background(Vla))
            model.hasReceipts -> YearsView(model)
            else -> StartView(model)
        }
        is YearModel.Stage.Shop -> ShopScreen(model, stage)
        is YearModel.Stage.Story -> StoryView(model, stage.stats, stage.isExample)
    }
}

/** A page that slides over the screen, up to just below the status bar. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun Sheet(background: Color, foreground: Color, onDismiss: () -> Unit, content: @Composable (close: () -> Unit) -> Unit) {
    val state = rememberBottomSheetState(SheetValue.Hidden, setOf(SheetValue.Hidden, SheetValue.Expanded))
    val scope = rememberCoroutineScope()
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        modifier = Modifier.statusBarsPadding(),
        sheetState = state,
        sheetMaxWidth = 10_000.dp,
        shape = RoundedCornerShape(topStart = 12.dp, topEnd = 12.dp),
        containerColor = background,
        contentColor = foreground,
        dragHandle = null,
        contentWindowInsets = { WindowInsets(0) },
    ) {
        Box(Modifier.fillMaxWidth().fillMaxSize()) {
            Colored(foreground) {
                content { scope.launch { state.hide() }.invokeOnCompletion { if (!state.isVisible) onDismiss() } }
            }
        }
    }
}
