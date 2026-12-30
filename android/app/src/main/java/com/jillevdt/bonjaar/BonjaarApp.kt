package com.jillevdt.bonjaar

import android.app.Application

class BonjaarApp : Application() {
    val engine by lazy { StatsEngine(this) }

    override fun onCreate() {
        super.onCreate()
        instance = this
    }

    companion object {
        lateinit var instance: BonjaarApp
            private set
    }
}
