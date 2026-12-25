plugins { id("com.android.application") }

val repo: Directory = rootProject.layout.projectDirectory.dir("..")

// The version lives in js/core.js, where Settings reads it too. tools/version.py raises it.
val appVersion = Regex("""var APP_VERSION='([^']*)', APP_BUILD=(\d+);""")
    .find(providers.fileContents(repo.file("js/core.js")).asText.get())
    ?: error("No APP_VERSION and APP_BUILD line in js/core.js")

// The release key never goes in the repository. See docs/ANDROID.md.
val keystore: String? = providers.environmentVariable("FRETROAD_KEYSTORE").orNull
val keystorePassword: String? = providers.environmentVariable("FRETROAD_KEYSTORE_PASSWORD").orNull

android {
    namespace = "io.github.tanmayhc7.fretroad"
    compileSdk = 37
    defaultConfig {
        // Do not change after release: Android would treat it as a different app.
        applicationId = "io.github.tanmayhc7.fretroad"
        minSdk = 26
        targetSdk = 37
        versionName = appVersion.groupValues[1]
        versionCode = appVersion.groupValues[2].toInt()
    }
    signingConfigs {
        if (keystore != null) create("release") {
            storeFile = file(keystore)
            storePassword = keystorePassword
            keyAlias = "fretroad"
            keyPassword = keystorePassword
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
            signingConfig = signingConfigs.findByName("release")
        }
    }
    buildFeatures { buildConfig = true }
    lint { warningsAsErrors = true; disable += listOf("GradleDependency", "NewerVersionAvailable", "AndroidGradlePluginVersion") }
}

/** Copies the game from the repo root into the app's assets, so there is one codebase. */
abstract class CopyWeb @Inject constructor(private val files: FileSystemOperations) : DefaultTask() {
    @get:InputFiles @get:PathSensitive(PathSensitivity.RELATIVE) abstract val web: ConfigurableFileCollection
    @get:Internal abstract val root: DirectoryProperty
    @get:OutputDirectory abstract val out: DirectoryProperty

    @TaskAction fun copy() {
        files.sync {
            from(root) { include("index.html", "css/**", "js/**", "fonts/**", "assets/**") }
            into(out.dir("web"))
        }
    }
}

val copyWeb = tasks.register<CopyWeb>("copyWeb") {
    root = repo
    web.from(repo.file("index.html"), repo.dir("css"), repo.dir("js"), repo.dir("fonts"), repo.dir("assets"))
}

androidComponents.onVariants { it.sources.assets?.addGeneratedSourceDirectory(copyWeb, CopyWeb::out) }
