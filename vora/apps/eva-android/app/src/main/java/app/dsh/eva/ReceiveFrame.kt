package app.dsh.eva

import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.channels.ReceiveChannel
import kotlinx.coroutines.selects.onTimeout
import kotlinx.coroutines.selects.select

// A timer must not cancel a receive that already consumed a signed reply.
@OptIn(ExperimentalCoroutinesApi::class)
internal suspend fun <T> ReceiveChannel<T>.receiveFrameOrTick(milliseconds: Long): T? = select {
    onReceive { it }
    onTimeout(milliseconds) { null }
}
