import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
    id("org.jetbrains.kotlin.plugin.serialization")
}

// The upload key for Google Play stays out of git. Without this file the release build isn't signed. See the README.
val keystore = Properties().apply {
    rootDir.resolve("keystore.properties").takeIf { it.exists() }?.inputStream()?.use(::load)
}

android {
    namespace = "com.jillevdt.bonjaar"
    compileSdk {
        version = release(37) { minorApiLevel = 2 }
    }

    defaultConfig {
        applicationId = "com.jillevdt.bonjaar"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "1.3"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        // Empty means the public website. See the README.
        buildConfigField("String", "SITE", "\"\"")
    }

    signingConfigs {
        if (!keystore.isEmpty) create("upload") {
            storeFile = rootDir.resolve(keystore.getProperty("storeFile"))
            storePassword = keystore.getProperty("storePassword")
            keyAlias = keystore.getProperty("keyAlias")
            keyPassword = keystore.getProperty("keyPassword")
        }
    }

    buildTypes {
        debug {
            buildConfigField("String", "SITE", "\"${providers.gradleProperty("site").getOrElse("")}\"")
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            signingConfig = signingConfigs.findByName("upload")
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
        }
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    lint {
        // These look up every library online, which takes minutes and fails builds that didn't change.
        disable += setOf("GradleDependency", "NewerVersionAvailable", "AndroidGradlePluginVersion")
    }

    sourceSets["main"].assets.directories.add("generated/assets")
}

dependencies {
    implementation(platform("androidx.compose:compose-bom:2026.12.00"))
    implementation("androidx.compose.material3:material3")
    implementation("androidx.activity:activity-compose:1.13.1")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.11.1")
    implementation("androidx.webkit:webkit:1.18.0")
    implementation("androidx.javascriptengine:javascriptengine:1.1.1")
    implementation("androidx.concurrent:concurrent-futures-ktx:1.3.0")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.13.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.11.0")
    androidTestImplementation("androidx.test:runner:1.7.0")
    androidTestImplementation("androidx.test.ext:junit:1.3.0")
}

// On every build, so that the app never ships with older statistics than the website.
val generateFromWebsite = tasks.register<Exec>("generateFromWebsite") {
    val scripts = rootDir.resolve("../scripts")
    inputs.files(
        scripts.resolve("app-files.mjs"), scripts.resolve("build-android.mjs"),
        rootDir.resolve("../extension/collect.js"), rootDir.resolve("../components/groceries.tsx"),
    )
    inputs.files(fileTree(rootDir.resolve("../lib/wrapped")))
    outputs.dir("generated/assets")
    // Android Studio doesn't know the PATH of the terminal.
    environment("PATH", "${System.getenv("PATH")}:/opt/homebrew/bin:/usr/local/bin")
    commandLine("sh", "-c", "exec node \"$1\"", "sh", scripts.resolve("build-android.mjs").path)
}
tasks.named("preBuild") { dependsOn(generateFromWebsite) }
