package com.jillevdt.bonjaar

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.vector.PathParser
import kotlinx.serialization.Serializable

/** The website's map and groceries. See scripts/build-android.mjs. */
@Serializable
class Drawing(val width: Float, val height: Float, private val shapes: List<Shape>) {
    @Serializable
    class Shape(private val path: String, private val fill: String?, private val stroke: String?, val strokeWidth: Float) {
        val outline by lazy { PathParser().parsePathString(path).toPath() }
        val fillColor by lazy { fill?.let(::color) }
        val strokeColor by lazy { stroke?.let(::color) }

        private fun color(hex: String) = Color(0xFF000000 or hex.removePrefix("#").toLong(16))
    }

    fun DrawScope.draw() = scale(size.width / width, pivot = Offset.Zero) {
        for (shape in shapes) {
            shape.fillColor?.let { drawPath(shape.outline, it) }
            shape.strokeColor?.let {
                drawPath(shape.outline, it, style = Stroke(shape.strokeWidth, cap = StrokeCap.Round, join = StrokeJoin.Round))
            }
        }
    }

    companion object {
        private val all: Map<String, Drawing> by lazy {
            json.decodeFromString(BonjaarApp.instance.assets.open("drawings.json").use { it.readBytes().decodeToString() })
        }

        operator fun get(name: String): Drawing = all.getValue(name)
    }
}

/** Give it a width or a height, and the other one follows. */
@Composable
fun DrawingView(name: String, modifier: Modifier = Modifier) {
    val drawing = Drawing[name]
    Canvas(modifier.aspectRatio(drawing.width / drawing.height)) { with(drawing) { draw() } }
}
