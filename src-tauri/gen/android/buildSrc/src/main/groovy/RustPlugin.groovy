import com.android.build.api.dsl.ApplicationExtension
import org.gradle.api.DefaultTask
import org.gradle.api.Plugin
import org.gradle.api.Project

class Config {
    String rootDirRel
}

class RustPlugin implements Plugin<Project> {
    void apply(Project project) {
        def config = project.extensions.create("rust", Config)

        def defaultAbiList = ["arm64-v8a", "armeabi-v7a", "x86", "x86_64"]
        def abiProp = project.findProperty("abiList")
        def abiList = abiProp ? abiProp.toString().split(",") as List : defaultAbiList

        def defaultArchList = ["arm64", "arm", "x86", "x86_64"]
        def archProp = project.findProperty("archList")
        def archList = archProp ? archProp.toString().split(",") as List : defaultArchList

        def targetProp = project.findProperty("targetList")
        def targetsList = targetProp ? targetProp.toString().split(",") as List : ["aarch64", "armv7", "i686", "x86_64"]

        project.pluginManager.withPlugin("com.android.application") {
            def androidExt = project.extensions.getByType(ApplicationExtension)
            androidExt.flavorDimensions.add("abi")
            androidExt.productFlavors {
                create("universal") {
                    dimension = "abi"
                    ndk {
                        abiFilters.addAll(abiList)
                    }
                }
                defaultArchList.eachWithIndex { arch, index ->
                    create(arch) {
                        dimension = "abi"
                        ndk {
                            abiFilters.add(defaultAbiList[index])
                        }
                    }
                }
            }
        }

        project.afterEvaluate {
            ["debug", "release"].each { profile ->
                def profileCapitalized = profile.substring(0, 1).toUpperCase() + profile.substring(1)
                def buildTask = project.tasks.maybeCreate("rustBuildUniversal${profileCapitalized}", DefaultTask)
                buildTask.group = "rust"
                buildTask.description = "Build dynamic library in ${profile} mode for all targets"
                project.tasks.named("mergeUniversal${profileCapitalized}JniLibFolders").configure {
                    dependsOn(buildTask)
                }

                targetsList.eachWithIndex { targetName, index ->
                    def targetArch = archList[index]
                    def targetArchCapitalized = targetArch.substring(0, 1).toUpperCase() + targetArch.substring(1)
                    def targetBuildTask = project.tasks.register(
                        "rustBuild${targetArchCapitalized}${profileCapitalized}",
                        BuildTask
                    ) {
                        group = "rust"
                        description = "Build dynamic library in ${profile} mode for ${targetArch}"
                        rootDirRel = config.rootDirRel
                        projectDir = project.projectDir.path
                        target = targetName
                        release = profile == "release"
                    }
                    buildTask.dependsOn(targetBuildTask)
                    project.tasks.named("merge${targetArchCapitalized}${profileCapitalized}JniLibFolders").configure {
                        dependsOn(targetBuildTask)
                    }
                }
            }
        }
    }
}
