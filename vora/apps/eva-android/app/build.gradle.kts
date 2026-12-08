import java.net.URI

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}
android {
    namespace = "app.dsh.eva"
    compileSdk = 36
    defaultConfig {
        applicationId = "app.dsh.eva"
        minSdk = 26
        targetSdk = 36
        versionCode = 2
        versionName = "0.1.1"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        val origin = providers.gradleProperty("evaOrigin").orElse("").get()
        require(origin.isEmpty() || Regex("https://[a-zA-Z0-9.:-]+").matches(origin))
        buildConfigField("String", "SERVICE_ORIGIN", "\"$origin\"")
        manifestPlaceholders["evaHost"] = if (origin.isEmpty()) "unconfigured.invalid" else URI(origin).host
    }
    buildFeatures { compose = true; buildConfig = true }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    buildTypes { release { isMinifyEnabled = true; proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro") } }
}
kotlin { compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) } }

dependencies {
    implementation(project(":provisioning"))
    implementation("org.greenrobot:eventbus:3.3.1")
    implementation(platform("androidx.compose:compose-bom:2025.08.01"))
    implementation("androidx.activity:activity-compose:1.10.1")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.9.2")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.9.2")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.9.2")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.10.2")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.9.0")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("com.journeyapps:zxing-android-embedded:4.3.0")
    implementation("io.github.webrtc-sdk:android:150.7871.01")
    androidTestImplementation("androidx.test:runner:1.6.2")
    androidTestImplementation("androidx.test.ext:junit:1.2.1")
}

val developmentTrust = layout.buildDirectory.dir("generated/developmentTrust")
val developmentCa = providers.gradleProperty("evaDevelopmentCa")
val generateDevelopmentTrust by tasks.registering {
    inputs.property("caPath", developmentCa.orElse(""))
    if (developmentCa.isPresent) inputs.file(developmentCa)
    outputs.dir(developmentTrust)
    doLast {
        val directory = developmentTrust.get().asFile
        directory.deleteRecursively()
        val xml = directory.resolve("xml/development_network_security.xml")
        xml.parentFile.mkdirs()
        val domain = if (developmentCa.isPresent) {
            val certificate = directory.resolve("raw/development_ca.pem")
            certificate.parentFile.mkdirs()
            file(developmentCa.get()).copyTo(certificate)
            "<domain-config><domain includeSubdomains=\"false\">localhost</domain><trust-anchors><certificates src=\"@raw/development_ca\"/></trust-anchors></domain-config>"
        } else ""
        xml.writeText("<network-security-config><base-config cleartextTrafficPermitted=\"false\"><trust-anchors><certificates src=\"system\"/></trust-anchors></base-config>$domain</network-security-config>")
    }
}
android.sourceSets.getByName("debug").res.srcDir(developmentTrust)
tasks.matching { it.name == "preDebugBuild" }.configureEach { dependsOn(generateDevelopmentTrust) }

val characterAssets = layout.buildDirectory.dir("generated/characterAssets")
val syncCharacterRenderer by tasks.registering(Sync::class) {
    from("../../../packages/dsh-call/assets") { include("mobile-renderer.js", "licenses/**", "sprites/**"); rename("mobile-renderer.js", "renderer.js") }
    into(characterAssets)
}
android.sourceSets.getByName("main").assets.srcDir(characterAssets)
val prepareCharacter by tasks.registering(Exec::class) {
    dependsOn(syncCharacterRenderer)
    inputs.files(fileTree("../../../packages/dsh-call/assets/sprites/eva"), "../prepare-character.mjs")
    outputs.file(characterAssets.map { it.file("preview-character.json") })
    commandLine("node", "../prepare-character.mjs", characterAssets.get().asFile.absolutePath)
}
tasks.matching { it.name == "preBuild" }.configureEach { dependsOn(prepareCharacter) }
