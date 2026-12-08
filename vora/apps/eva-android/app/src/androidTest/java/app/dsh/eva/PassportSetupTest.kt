package app.dsh.eva

import android.content.res.Configuration
import androidx.lifecycle.Lifecycle
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.greenrobot.eventbus.EventBus
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class PassportSetupTest {
    @Test fun setupEntryClosesWithoutBluetoothPermissionsAndCanReopen() {
        repeat(3) {
            val scenario = ActivityScenario.launch(PassportSetupActivity::class.java)
            scenario.onActivity { activity ->
                assertTrue(EventBus.getDefault().isRegistered(activity))
                assertTrue(activity.window.decorView.isShown)
                assertTrue(BuildConfig.SERVICE_ORIGIN.startsWith("https://"))
            }
            scenario.moveToState(Lifecycle.State.CREATED)
            scenario.moveToState(Lifecycle.State.RESUMED)
            scenario.recreate()
            scenario.onActivity { activity -> assertTrue(EventBus.getDefault().isRegistered(activity)) }
            scenario.close()
        }
    }
}
