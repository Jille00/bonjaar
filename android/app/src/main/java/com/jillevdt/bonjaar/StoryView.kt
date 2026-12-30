package com.jillevdt.bonjaar

import android.app.Activity
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.displayCutout
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsIgnoringVisibility
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.union
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.PointerInputScope
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import kotlin.math.abs

/** Leaves room for the slide, which does grow along with the text size. */
@Composable
fun LimitedText(content: @Composable () -> Unit) {
    val density = LocalDensity.current
    CompositionLocalProvider(LocalDensity provides Density(density.density, density.fontScale.coerceAtMost(1.3f)), content = content)
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun StoryView(model: YearModel, stats: WrappedStats, isExample: Boolean) {
    val slides = remember(stats) { Slide.all(stats) }
    var index by remember(stats) { mutableIntStateOf(0) }
    val slide = slides[index]
    val background by animateColorAsState(slide.background, tween(400))
    fun go(target: Int) {
        if (target in slides.indices) index = target
    }

    HiddenStatusBar()
    BackHandler { if (index > 0) go(index - 1) else model.goHome() }

    Column(
        Modifier
            .fillMaxSize()
            .background(background)
            .windowInsetsPadding(WindowInsets.statusBarsIgnoringVisibility.union(WindowInsets.displayCutout)),
    ) {
        Colored(slide.foreground) {
            LimitedText {
                Row(Modifier.fillMaxWidth().padding(horizontal = 24.dp), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                    Sign("Bonjaar", 22, width = SignWidth.EXPANDED)
                    LinkButton(if (isExample) "Maak die van jou" else "Alle jaren", underline = false, onClick = model::goHome)
                }
            }
        }
        AnimatedContent(
            index,
            Modifier
                .weight(1f)
                .fillMaxWidth()
                .clipToBounds()
                .pointerInput(slides, index) {
                    detectStep { go(index + it) }
                },
            transitionSpec = {
                val side = if (targetState > initialState) 1 else -1
                slideInHorizontally(tween(400)) { it * side } togetherWith slideOutHorizontally(tween(400)) { -it * side }
            },
        ) { shown -> Colored(slides[shown].foreground) { SlideView(model, slides[shown], stats, isExample) } }
        LimitedText { Belt(slides, index, ::go) }
    }
}

/**
 * Gives 1 for the next slide and -1 for the previous one. One place for tapping and swiping, because
 * a quick swipe can arrive as nothing but a start and an end, which looks like a tap.
 */
private suspend fun PointerInputScope.detectStep(onStep: (Int) -> Unit) = awaitEachGesture {
    val down = awaitFirstDown(requireUnconsumed = false)
    val isOnButton = down.isConsumed
    var isSwipe = false
    while (true) {
        val change = awaitPointerEvent().changes.find { it.id == down.id } ?: break
        val moved = change.position - down.position
        // The slide itself is scrolling.
        if (change.pressed && change.isConsumed && !isSwipe) break
        if (abs(moved.x) > viewConfiguration.touchSlop && abs(moved.x) > abs(moved.y)) isSwipe = true
        val wasConsumed = change.isConsumed
        if (isSwipe) change.consume()
        if (change.pressed) continue
        val isTap = !isOnButton && !wasConsumed && moved.getDistance() <= viewConfiguration.touchSlop &&
            change.uptimeMillis - down.uptimeMillis < viewConfiguration.longPressTimeoutMillis
        if (isSwipe) {
            if (abs(moved.x) > 30.dp.toPx()) onStep(if (moved.x < 0) 1 else -1)
        } else if (isTap) {
            onStep(if (down.position.x < 110.dp.toPx()) -1 else 1)
        }
        break
    }
}

@Composable
private fun HiddenStatusBar() {
    val view = LocalView.current
    DisposableEffect(view) {
        val controller = WindowCompat.getInsetsController((view.context as Activity).window, view)
        controller.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        controller.hide(WindowInsetsCompat.Type.statusBars())
        // The belt is dark.
        controller.isAppearanceLightNavigationBars = false
        onDispose {
            controller.show(WindowInsetsCompat.Type.statusBars())
            controller.isAppearanceLightNavigationBars = true
        }
    }
}

/** The checkout belt. Every slide is one grocery, and the current one lies at the front. */
@Composable
private fun Belt(slides: List<Slide>, index: Int, onSelect: (Int) -> Unit) {
    val spacing = 84.dp
    val shift by animateDpAsState(24.dp - spacing * index, tween(400))
    Column(Modifier.background(Rubber).navigationBarsPadding()) {
        Box(Modifier.fillMaxWidth().height(7.dp).background(Color(0xFF8F8A93)))
        Row(Modifier.fillMaxWidth().height(101.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.weight(1f).fillMaxHeight().clipToBounds(), contentAlignment = Alignment.BottomStart) {
                Row(Modifier.wrapContentWidth(Alignment.Start, unbounded = true).offset { IntOffset(shift.roundToPx(), 0) }.padding(bottom = 12.dp)) {
                    slides.forEachIndexed { position, slide ->
                        Box(
                            Modifier
                                .width(spacing)
                                .alpha(if (position == index) 1f else 0.45f)
                                .semantics {
                                    contentDescription = slide.label
                                    selected = position == index
                                }
                                .clickable(remember { MutableInteractionSource() }, null, role = Role.Button) { onSelect(position) },
                        ) { DrawingView(slide.grocery, Modifier.height(78.dp)) }
                    }
                }
            }
            if (index < slides.lastIndex) {
                Text(
                    if (index == 0) "Start" else "Verder",
                    Modifier
                        .padding(horizontal = 16.dp)
                        .clip(CircleShape)
                        .background(Vla)
                        .clickable(role = Role.Button) { onSelect(index + 1) }
                        .padding(horizontal = 22.dp, vertical = 14.dp),
                    color = Aubergine,
                    style = Type.headline,
                )
            }
        }
    }
}
