package id.asker.lantunin;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.BitmapFactory;
import android.graphics.drawable.Icon;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

/** Menjaga file lagu tetap diputar di latar belakang, lengkap dengan tombol di notifikasi dan layar kunci. */
public class MusicService extends Service implements AudioManager.OnAudioFocusChangeListener {
    static final int ID = 7;
    static MusicService current;

    MediaSession session;
    AudioManager audio;
    PowerManager.WakeLock wake;
    boolean focus, resume;

    /** Kabel headset dicabut atau Bluetooth putus: jeda, supaya suara tidak pindah ke speaker. */
    final BroadcastReceiver unplug = new BroadcastReceiver() { @Override public void onReceive(Context c, Intent i) { send("pause", 0); } };

    @Override public void onCreate() {
        super.onCreate();
        current = this;
        audio = (AudioManager) getSystemService(AUDIO_SERVICE);
        wake = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "lantunin:musik");
        wake.setReferenceCounted(false);
        session = new MediaSession(this, "Lantunin");
        session.setFlags(MediaSession.FLAG_HANDLES_MEDIA_BUTTONS | MediaSession.FLAG_HANDLES_TRANSPORT_CONTROLS);
        session.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { send("play", 0); }
            @Override public void onPause() { send("pause", 0); }
            @Override public void onSkipToNext() { send("next", 0); }
            @Override public void onSkipToPrevious() { send("prev", 0); }
            @Override public void onSeekTo(long ms) { send("seek", ms / 1000.0); }
            @Override public void onStop() { quit(); }
        });
        session.setActive(true);
        registerReceiver(unplug, new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY));
        channel();
    }

    /** NotificationChannel ada mulai Android 8, jadi dipanggil lewat refleksi. */
    void channel() {
        if (Build.VERSION.SDK_INT < 26) return;
        try {
            Class<?> c = Class.forName("android.app.NotificationChannel");
            Object ch = c.getConstructor(String.class, CharSequence.class, int.class).newInstance("musik", "Pemutar lagu", 2);
            NotificationManager.class.getMethod("createNotificationChannel", c).invoke(getSystemService(NOTIFICATION_SERVICE), ch);
        } catch (Exception e) { android.util.Log.w("Lantunin", "channel", e); }
    }

    Notification.Builder builder() {
        if (Build.VERSION.SDK_INT >= 26) try { return Notification.Builder.class.getConstructor(Context.class, String.class).newInstance(this, "musik"); } catch (Exception e) { }
        return new Notification.Builder(this);
    }

    @Override public int onStartCommand(Intent i, int flags, int id) {
        String a = i == null ? null : i.getAction();
        MainActivity m = MainActivity.current;
        if (m == null) { quit(); return START_NOT_STICKY; }
        show(m.song);
        if ("stop".equals(a)) { send("pause", 0); quit(); } else if (a != null) send(a, 0);
        return START_NOT_STICKY;
    }

    void send(String c, double v) { MainActivity m = MainActivity.current; if (m != null) m.command(c, v); else quit(); }

    PendingIntent action(String a, int n) { return PendingIntent.getService(this, n, new Intent(this, MusicService.class).setAction(a), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE); }

    Notification.Action button(int icon, String label, String a, int n) { return new Notification.Action.Builder(Icon.createWithResource(this, icon), label, action(a, n)).build(); }

    void show(MainActivity.Song s) {
        boolean on = s.playing || s.busy;
        if (s.playing && !focus) focus = audio.requestAudioFocus(this, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
        if (on) { resume = false; wake.acquire(20 * 60 * 1000L); } else if (wake.isHeld()) wake.release();
        session.setMetadata(new MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE, s.title).putString(MediaMetadata.METADATA_KEY_ARTIST, "Lantunin").putLong(MediaMetadata.METADATA_KEY_DURATION, s.dur).build());
        session.setPlaybackState(new PlaybackState.Builder()
            .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS | PlaybackState.ACTION_SEEK_TO | PlaybackState.ACTION_STOP)
            .setState(s.playing ? PlaybackState.STATE_PLAYING : s.busy ? PlaybackState.STATE_BUFFERING : PlaybackState.STATE_PAUSED, s.pos, s.playing ? s.speed : 0).build());
        Intent open = new Intent(this, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        Notification n = builder().setSmallIcon(android.R.drawable.ic_media_play).setLargeIcon(BitmapFactory.decodeResource(getResources(), R.mipmap.ic_launcher))
            .setContentTitle(s.title).setContentText(s.busy && !s.playing ? "Menyiapkan lagu" : "Lantunin").setColor(0xFFE3244F)
            .setContentIntent(PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE))
            .setVisibility(Notification.VISIBILITY_PUBLIC).setShowWhen(false).setOngoing(on)
            .addAction(button(android.R.drawable.ic_media_previous, "Ulang", "prev", 1))
            .addAction(on ? button(android.R.drawable.ic_media_pause, "Jeda", "pause", 2) : button(android.R.drawable.ic_media_play, "Putar", "play", 3))
            .addAction(button(android.R.drawable.ic_media_next, "Berikutnya", "next", 4))
            .addAction(button(android.R.drawable.ic_menu_close_clear_cancel, "Tutup", "stop", 5))
            .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0, 1, 2)).build();
        try { startForeground(ID, n); } catch (Exception e) { android.util.Log.w("Lantunin", "foreground", e); }
    }

    @Override public void onAudioFocusChange(int c) {
        MainActivity m = MainActivity.current; if (m == null) return;
        if (c == AudioManager.AUDIOFOCUS_LOSS) { focus = false; resume = false; send("pause", 0); }
        else if (c == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) { boolean was = m.song.playing; send("pause", 0); resume = was; }
        else if (c == AudioManager.AUDIOFOCUS_GAIN && resume) { resume = false; send("play", 0); }
    }

    void quit() { stopForeground(true); stopSelf(); }

    @Override public void onTaskRemoved(Intent i) { send("pause", 0); quit(); }

    @Override public void onDestroy() {
        if (current == this) current = null;
        unregisterReceiver(unplug);
        audio.abandonAudioFocus(this);
        if (wake.isHeld()) wake.release();
        session.setActive(false); session.release();
        stopForeground(true);
        super.onDestroy();
    }
    @Override public IBinder onBind(Intent i) { return null; }
}
