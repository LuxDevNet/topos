import java.io.File
import org.apache.tools.ant.taskdefs.condition.Os
import org.gradle.api.DefaultTask
import org.gradle.api.GradleException
import org.gradle.api.logging.LogLevel
import org.gradle.api.tasks.Input
import org.gradle.api.tasks.TaskAction
import org.gradle.process.ExecOperations

import javax.inject.Inject

abstract class BuildTask extends DefaultTask {
    @Inject
    abstract ExecOperations getExecOperations()

    @Input
    String rootDirRel

    @Input
    String projectDir

    @Input
    String target

    @Input
    Boolean release

    @TaskAction
    void assemble() {
        def executable = "bun"
        try {
            runTauriCli(executable)
        } catch (Exception e) {
            if (Os.isFamily(Os.FAMILY_WINDOWS)) {
                def fallbacks = ["${executable}.exe", "${executable}.cmd", "${executable}.bat"]
                Exception last = e
                for (String fallback : fallbacks) {
                    try {
                        runTauriCli(fallback)
                        return
                    } catch (Exception fallbackException) {
                        last = fallbackException
                    }
                }
                throw last
            } else {
                throw e
            }
        }
    }

    void runTauriCli(String executable) {
        if (rootDirRel == null) {
            throw new GradleException("rootDirRel cannot be null")
        }
        if (target == null) {
            throw new GradleException("target cannot be null")
        }
        if (release == null) {
            throw new GradleException("release cannot be null")
        }
        execOperations.exec { spec ->
            spec.workingDir(new File(projectDir, rootDirRel))
            spec.executable(executable)
            spec.args("tauri", "android", "android-studio-script")
            if (logger.isEnabled(LogLevel.DEBUG)) {
                spec.args("-vv")
            } else if (logger.isEnabled(LogLevel.INFO)) {
                spec.args("-v")
            }
            if (release) {
                spec.args("--release")
            }
            spec.args("--target", target)
        }.assertNormalExitValue()
    }
}
