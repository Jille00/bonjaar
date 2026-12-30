package com.jillevdt.bonjaar

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.PointerInputScope
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.dp
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.log10
import kotlin.math.pow

/** Round numbers for the lines of a chart, a bit wider than the values. */
fun niceSteps(low: Double, high: Double, count: Int): List<Double> {
    val range = (high - low).takeIf { it > 0 } ?: 1.0
    val rough = range / count
    val power = 10.0.pow(floor(log10(rough)))
    val step = power * listOf(1.0, 2.0, 2.5, 5.0, 10.0).first { it >= rough / power * 0.999 }
    val first = floor(low / step).toLong()
    val last = ceil(high / step).toLong()
    return (first..last).map { it * step }
}

/** What someone spent in every month. */
@Composable
fun MonthBars(months: List<Insights.Month>) {
    val measurer = rememberTextMeasurer()
    Canvas(Modifier.fillMaxWidth().height(180.dp).clearAndSetSemantics {}) {
        val style = Type.caption.copy(color = Melk)
        val steps = niceSteps(0.0, months.maxOf { it.spent }.coerceAtLeast(1.0), 3)
        val labels = steps.map { measurer.measure(Format.euro(it, cents = false), style) }
        val right = size.width - labels.maxOf { it.size.width } - 6.dp.toPx()
        val top = labels[0].size.height / 2f
        val bottom = size.height - labels[0].size.height - 6.dp.toPx()
        fun y(value: Double) = bottom - ((bottom - top) * value / steps.last()).toFloat()
        steps.forEachIndexed { index, step ->
            drawLine(Melk.copy(alpha = 0.25f), Offset(0f, y(step)), Offset(right, y(step)), 1.dp.toPx())
            drawText(labels[index], topLeft = Offset(right + 6.dp.toPx(), y(step) - labels[index].size.height / 2f))
        }
        val first = Format.position(months.first().month)
        val slot = right / (Format.position(months.last().month) - first + 1)
        val every = ceil(months.size / 4.0).toInt()
        months.forEachIndexed { index, item ->
            val x = slot * (Format.position(item.month) - first)
            drawRect(Vla, Offset(x + slot * 0.1f, y(item.spent)), Size(slot * 0.8f, bottom - y(item.spent)))
            if (index % every == 0) {
                val label = measurer.measure(Format.axisMonth(item.month), style)
                if (x + label.size.width <= right) drawText(label, topLeft = Offset(x + slot * 0.1f, bottom + 6.dp.toPx()))
            }
        }
    }
}

/** The price of one product. A price stays the same until it changes. */
@Composable
fun StepLine(points: List<ProductHistory.Point>) {
    Canvas(Modifier.fillMaxWidth().height(80.dp).clearAndSetSemantics {}) {
        val low = points.minOf { it.cents }
        val range = (points.maxOf { it.cents } - low).coerceAtLeast(1)
        val first = Format.position(points.first().month)
        val length = (Format.position(points.last().month) - first).coerceAtLeast(1)
        val margin = 4.dp.toPx()
        fun x(point: ProductHistory.Point) = margin + (size.width - 2 * margin) * (Format.position(point.month) - first) / length
        fun y(point: ProductHistory.Point) = size.height - margin - (size.height - 2 * margin) * (point.cents - low) / range
        val path = Path().apply {
            moveTo(x(points[0]), y(points[0]))
            for ((before, after) in points.zipWithNext()) {
                lineTo(x(after), y(before))
                lineTo(x(after), y(after))
            }
        }
        drawPath(path, Radijs, style = Stroke(3.dp.toPx(), join = StrokeJoin.Round))
    }
}

/** What a basket of € 100 costs in every month, next to the official prices. Hold a finger on it to pick a month. */
@Composable
fun BasketLines(
    months: List<PriceReport.Month>, official: List<PriceReport.Month>, shown: PriceReport.Month, isTouched: Boolean,
    onTouch: (PriceReport.Month?) -> Unit,
) {
    val measurer = rememberTextMeasurer()
    val style = Type.caption.copy(color = Melk)
    val all = (months + official).map { it.index * 100 }
    val steps = niceSteps(all.min(), all.max(), 4)
    val first = Format.position(months.first().month)
    val length = (Format.position(months.last().month) - first).coerceAtLeast(1)
    val labels = steps.map { "€ ${Format.decimal(it, 2)}" }

    val widest = labels.maxOf { measurer.measure(it, style).size.width }
    fun PointerInputScope.nearest(x: Float): PriceReport.Month {
        val gap = 8.dp.toPx()
        val position = first + (x - widest - gap) / (size.width - widest - 2 * gap) * length
        return months.minBy { abs(Format.position(it.month) - position) }
    }

    Canvas(
        Modifier
            .fillMaxWidth()
            .height(230.dp)
            .clearAndSetSemantics {}
            .pointerInput(months, widest) {
                detectTapGestures(
                    onPress = {
                        onTouch(nearest(it.x))
                        tryAwaitRelease()
                        onTouch(null)
                    },
                )
            }
            .pointerInput(months, widest) {
                detectHorizontalDragGestures(onDragEnd = { onTouch(null) }, onDragCancel = { onTouch(null) }) { change, _ ->
                    onTouch(nearest(change.position.x))
                }
            },
    ) {
        val left = widest + 8.dp.toPx()
        val right = size.width - 8.dp.toPx()
        val textHeight = measurer.measure("€", style).size.height
        val top = textHeight / 2f
        val bottom = size.height - textHeight - 8.dp.toPx()
        fun x(month: String) = left + (right - left) * (Format.position(month) - first) / length
        fun y(index: Double) = bottom - ((bottom - top) * (index * 100 - steps.first()) / (steps.last() - steps.first())).toFloat()

        steps.forEachIndexed { index, step ->
            val height = y(step / 100)
            drawLine(Melk.copy(alpha = 0.3f), Offset(left, height), Offset(size.width, height), 1.dp.toPx())
            drawText(measurer.measure(labels[index], style), topLeft = Offset(0f, height - textHeight / 2f))
        }
        // About four months. The last one is left out, because its label wouldn't fit.
        for (index in 0 until months.size - 1 step maxOf(1, (months.size + 2) / 4)) {
            val label = measurer.measure(Format.axisMonth(months[index].month), style)
            val start = x(months[index].month)
            if (start + label.size.width <= size.width) drawText(label, topLeft = Offset(start, bottom + 8.dp.toPx()))
        }

        fun line(items: List<PriceReport.Month>, color: Color, isDotted: Boolean) {
            if (items.isEmpty()) return
            val path = Path().apply {
                items.forEachIndexed { index, item ->
                    if (index == 0) moveTo(x(item.month), y(item.index)) else lineTo(x(item.month), y(item.index))
                }
            }
            drawPath(path, color, style = basketStroke(3.dp.toPx(), 6.dp.toPx(), isDotted))
        }
        line(official, Melk, isDotted = true)
        line(months, Vla, isDotted = false)
        if (isTouched) drawLine(Melk, Offset(x(shown.month), top), Offset(x(shown.month), bottom), 1.dp.toPx())
        drawCircle(Vla, 6.dp.toPx(), Offset(x(shown.month), y(shown.index)))
    }
}

/** Our own line is solid and the official one has dots. */
fun basketStroke(width: Float, gap: Float, isDotted: Boolean) = Stroke(
    width, cap = StrokeCap.Round, join = StrokeJoin.Round,
    pathEffect = if (isDotted) PathEffect.dashPathEffect(floatArrayOf(0.1f, gap)) else null,
)
