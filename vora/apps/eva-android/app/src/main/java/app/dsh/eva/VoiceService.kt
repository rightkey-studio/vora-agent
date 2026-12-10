package app.dsh.eva

import android.app.*
import android.content.Intent
import android.os.IBinder

class VoiceService : Service() {
    override fun onCreate() {
        super.onCreate()
        getSystemService(NotificationManager::class.java).createNotificationChannel(NotificationChannel("voice", "Vora 语音", NotificationManager.IMPORTANCE_LOW))
        val pending = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        startForeground(1, Notification.Builder(this, "voice").setSmallIcon(R.drawable.eva_icon).setContentTitle("正在与 Vora 对话").setContentText("点击返回对话并结束通话").setContentIntent(pending).setOngoing(true).build())
    }
    override fun onBind(intent: Intent?): IBinder? = null
}
