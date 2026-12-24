package com.repreactor.app;

import android.app.Activity;
import android.content.SharedPreferences;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.os.*;
import android.text.TextUtils;
import android.view.*;
import android.widget.*;
import java.util.*;

/** One set per screen: turn the bezel to change it, tap once to log it. */
public final class WatchActivity extends Activity {
    private static final int BG = 0xff000000, PANEL = 0xff281c38, BORDER = 0xff4a3563, WHITE = 0xfffbf0ff, MUTED = 0xffbfaecd,
        PINK = 0xffff77d6, CYAN = 0xff72e7ec, GREEN = 0xff92f2c3, ORANGE = 0xffffbf93, RED = 0xffff7b9c, INK = 0xff210c27;
    private static final int PERMISSIONS = 7;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private WatchHub hub;
    private SharedPreferences settings;
    private boolean onLoad;          // the bezel changes the load instead of the reps
    private float bezel;
    private View ring;
    private ScrollView scroll;
    private LinearLayout setBox, restBox, moreBox, rateBox;
    private TextView hold, top, name, detail, kgValue, repsValue, log, restClock, restNext, message, rir, effort, undo, previous, next, awake, allow;
    private final Runnable tick = new Runnable() {
        @Override public void run() {
            render();
            handler.postDelayed(this, 500);
        }
    };

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        settings = getSharedPreferences("watch-settings", MODE_PRIVATE);
        hub = WatchHub.get(this);
        build();
    }
    @Override protected void onStart() {
        super.onStart();
        hub.screen(this::render);
        handler.post(tick);
        askOnce();
    }
    @Override protected void onStop() {
        handler.removeCallbacks(tick);
        hub.screen(null);
        super.onStop();
    }

    private void askOnce() {
        if (!hub.session().active() || settings.getBoolean("asked", false)) return;
        settings.edit().putBoolean("asked", true).apply();
        askPermissions();
    }
    private void askPermissions() {
        List<String> wanted = new ArrayList<>();
        if (hub.hasHeart() && !hub.mayReadHeart()) wanted.add(WatchHub.heartPermission());
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != 0)
            wanted.add("android.permission.POST_NOTIFICATIONS");
        if (!wanted.isEmpty()) requestPermissions(wanted.toArray(new String[0]), PERMISSIONS);
    }
    @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        super.onRequestPermissionsResult(code, names, results);
        hub.sensing();
        render();
    }

    /* Bezel and crown */

    @Override public boolean dispatchGenericMotionEvent(MotionEvent event) {
        if (event.getAction() != MotionEvent.ACTION_SCROLL || !event.isFromSource(InputDevice.SOURCE_ROTARY_ENCODER))
            return super.dispatchGenericMotionEvent(event);
        LiveSession.Target set = hub.target();
        float turn = -event.getAxisValue(MotionEvent.AXIS_SCROLL);
        if (set == null || scroll.getScrollY() > dp(24)) {
            scroll.smoothScrollBy(0, Math.round(turn * dp(48)));
            return true;
        }
        bezel += turn;
        int steps = (int) bezel;
        if (steps == 0) return true;
        bezel -= steps;
        change(steps);
        return true;
    }
    private void change(int steps) {
        if (hub.session().resting(System.currentTimeMillis())) hub.addRest(steps * 15);
        else if (onLoad) hub.changeLoad(steps);
        else hub.changeReps(steps);
        ring.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK);
    }

    /* Layout */

    private void build() {
        boolean round = getResources().getConfiguration().isScreenRound();
        int height = getResources().getDisplayMetrics().heightPixels, width = getResources().getDisplayMetrics().widthPixels;
        FrameLayout frame = new FrameLayout(this);
        frame.setBackgroundColor(BG);
        scroll = new ScrollView(this);
        scroll.setVerticalScrollBarEnabled(false);
        LinearLayout page = column(null);
        scroll.addView(page);
        frame.addView(scroll);

        // First screenful: the set or the rest countdown.
        LinearLayout first = column(page);
        first.setMinimumHeight(height);
        first.setGravity(Gravity.CENTER);
        // The middle of a round screen is its widest part, so the controls go edge to edge there.
        int side = round ? Math.round(width * .1f) : dp(8);
        first.setPadding(dp(round ? 5 : 8), dp(round ? 10 : 6), dp(round ? 5 : 8), dp(6));
        top = text(first, 12, MUTED, false);
        name = text(first, 15, WHITE, true);
        name.setMaxLines(2);
        name.setEllipsize(TextUtils.TruncateAt.END);
        name.setPadding(round ? Math.round(width * .16f) : dp(4), 0, round ? Math.round(width * .16f) : dp(4), 0);
        detail = text(first, 12, CYAN, true);
        detail.setMaxLines(1);
        detail.setEllipsize(TextUtils.TruncateAt.END);
        message = text(first, 13, MUTED, false);

        setBox = column(first);
        LinearLayout values = row(setBox);
        button(values, "−", 42, PANEL, WHITE, () -> change(-1), true);
        LinearLayout middle = new LinearLayout(this);
        middle.setGravity(Gravity.CENTER);
        values.addView(middle, new LinearLayout.LayoutParams(0, -2, 1));
        kgValue = value(middle, 1.45f, () -> select(true));
        repsValue = value(middle, 1, () -> select(false));
        button(values, "+", 42, PANEL, WHITE, () -> change(1), true);
        log = button(setBox, "", 50, PINK, INK, () -> {
            boolean logged = hub.log();
            ring.performHapticFeedback(logged ? HapticFeedbackConstants.LONG_PRESS : HapticFeedbackConstants.KEYBOARD_TAP);
        }, false);
        log.setTextSize(16);
        size(log, round ? Math.round(width * .56f) : -1, dp(48));
        hold = button(setBox, local("Not yet", "Ainda não"), 40, PANEL, WHITE, () -> hub.notYet(), false);

        restBox = column(first);
        restClock = text(restBox, 42, CYAN, true);
        // Reps left in the set that was just logged. One tap, or none. Five fit across the widest part of a small watch.
        rateBox = row(restBox);
        String[] marks = {"0", "1", "2", "3+", "✕"};
        for (int i = 0; i < marks.length; i++) {
            int left = i == 4 ? -1 : i;
            TextView chip = button(rateBox, marks[i], 34, i == 4 ? PANEL : PINK, i == 4 ? RED : INK, () -> hub.rate(left), false);
            chip.setPadding(0, 0, 0, 0);
            ((LinearLayout.LayoutParams) chip.getLayoutParams()).setMargins(dp(1), 0, dp(1), 0);
            chip.setContentDescription(i == 4 ? local("The set failed", "A série falhou") : marks[i] + local(" reps left", " repetições sobrando"));
        }
        restNext = text(restBox, 13, WHITE, true);
        LinearLayout restButtons = row(restBox);
        button(restButtons, "+30 s", 46, PANEL, WHITE, () -> hub.addRest(30), false);
        button(restButtons, local("Skip", "Pular"), 46, PINK, INK, () -> hub.skipRest(), false);

        // Below the fold: the things that are not needed for every set.
        moreBox = column(page);
        moreBox.setPadding(side + dp(8), 0, side + dp(8), round ? height / 4 : dp(16));
        LinearLayout pair = row(moreBox);
        rir = button(pair, "", 46, PANEL, WHITE, () -> hub.cycleRir(), false);
        undo = button(pair, local("Undo", "Desfazer"), 46, PANEL, WHITE, () -> hub.undo(), false);
        effort = button(moreBox, "", 46, PANEL, WHITE, () -> { hub.toggleEffort(); scroll.smoothScrollTo(0, 0); }, false);
        LinearLayout move = row(moreBox);
        previous = button(move, "‹", 46, PANEL, WHITE, () -> jump(-1), false);
        previous.setContentDescription(local("Previous exercise", "Exercício anterior"));
        next = button(move, "›", 46, PANEL, WHITE, () -> jump(1), false);
        next.setContentDescription(local("Next exercise", "Próximo exercício"));
        awake = button(moreBox, "", 46, PANEL, WHITE, () -> {
            settings.edit().putBoolean("awake", !settings.getBoolean("awake", false)).apply();
            render();
        }, false);
        allow = button(moreBox, local("Allow heart rate", "Permitir frequência"), 46, PANEL, WHITE, this::askPermissions, false);

        ring = new Ring();
        frame.addView(ring);
        setContentView(frame);
    }
    private void select(boolean load) { onLoad = load; bezel = 0; render(); }
    private void jump(int direction) { hub.next(direction); scroll.smoothScrollTo(0, 0); }

    private void render() {
        LiveSession session = hub.session();
        LiveSession.Target set = hub.target();
        long now = System.currentTimeMillis();
        boolean active = session.active(), effortOn = hub.effortAt() > 0, resting = active && !effortOn && set != null && session.resting(now);
        if (active && effortOn || active && settings.getBoolean("awake", false)) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        int pulse = hub.pulse();
        top.setText(!active ? "REP REACTOR" : clock((now - session.started()) / 1000) + (pulse > 0 ? "  ♥ " + pulse : "") + (hub.calories() >= 0 && pulse < 0 ? "  " + hub.calories() + " kcal" : "") + (hub.waiting() > 0 ? "  ↑" + hub.waiting() : ""));
        top.setTextColor(pulse > 0 ? zone(pulse, session.json().optInt("hrMax")) : MUTED);
        name.setText(set != null ? set.name() : !active ? local("Start a workout on your phone", "Inicie um treino no celular")
            : session.hasPlan() ? local("Every set is logged", "Todas as séries registradas") : local("Update Rep Reactor on your phone", "Atualize o Rep Reactor no celular"));
        show(detail, set != null && !resting);
        show(message, set == null);
        show(setBox, set != null && !resting);
        show(restBox, resting);
        show(moreBox, active);
        message.setText(!active ? local("It appears here by itself", "Ele aparece aqui sozinho")
            : session.hasPlan() ? local("Finish on your phone", "Conclua no celular") : "");

        if (set != null) {
            boolean pt = session.portuguese();
            String shown = LiveSession.describe(set, hub.kg, hub.shownReps(), pt);
            if (!set.loaded()) onLoad = false;
            detail.setText((set.warm() ? local("Warm-up ", "Aquec. ") : local("Set ", "Série ")) + (set.index + 1) + "/" + set.total()
                + (hub.lifting() ? "  ·  " + local("counting", "contando") : hub.listening() ? "  ·  " + local("ready to count", "pronto para contar") : effortOn ? "  ·  " + clock((now - hub.effortAt()) / 1000) : set.last().isEmpty() ? "" : "  ·  " + local("last ", "última ") + set.last()));
            show(kgValue, set.loaded());
            face(kgValue, hub.kg < 0 ? "—" : LiveSession.number(hub.kg, pt), "kg", onLoad);
            face(repsValue, Integer.toString(hub.shownReps()), set.timed() ? "s" : "reps", !onLoad);
            boolean ready = !set.loaded() || hub.kg >= 0;
            int logsIn = hub.logsIn();
            log.setText(!ready ? local("Set the weight", "Defina a carga") : logsIn >= 0 ? "✓ " + hub.shownReps() + " · " + logsIn + " s"
                : hub.asking() ? "✓ " + hub.shownReps() + " reps?" : "✓ " + local("Log set", "Registrar"));
            show(hold, logsIn >= 0);
            log.setContentDescription(local("Log ", "Registrar ") + shown);
            log.setAlpha(ready ? 1f : .55f);
            restClock.setText(clock((session.rest() - now + 999) / 1000));
            restNext.setText(local("Next: set ", "Próxima: série ") + (set.index + 1) + " · " + shown);
            rir.setText(hub.failed ? local("Failed", "Falha") : "RIR " + (hub.rir < 0 ? "—" : hub.rir));
            rir.setTextColor(hub.failed ? RED : hub.rir < 0 ? MUTED : CYAN);
            show(rir, !set.timed());
            show(effort, hub.canCount());
            effort.setText(set.timed() ? hub.counting() ? local("Stop timer", "Parar") : local("Start timer", "Cronometrar")
                : hub.automatic() ? local("Counts and logs · on", "Conta e registra · sim") : local("Count and log for me", "Contar e registrar"));
        }
        show(rateBox, session.lastUnrated() != null);
        show(undo, session.canUndo());
        show(previous, session.neighbour(-1) != null);
        show(next, session.neighbour(1) != null);
        awake.setText(settings.getBoolean("awake", false) ? local("Screen stays on", "Tela sempre ligada") : local("Keep screen on", "Manter tela ligada"));
        show(allow, active && hub.hasHeart() && !hub.mayReadHeart());
        ring.invalidate();
    }

    /** Outer arc: rest while resting, otherwise the sets done. Dots: the sets of this exercise. */
    private final class Ring extends View {
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        Ring() { super(WatchActivity.this); }
        @Override protected void onDraw(Canvas canvas) {
            LiveSession session = hub.session();
            if (!session.active() || !getResources().getConfiguration().isScreenRound()) return;
            long now = System.currentTimeMillis();
            float inset = dp(4), size = Math.min(getWidth(), getHeight());
            boolean resting = session.resting(now) && hub.effortAt() == 0;
            int[] sets = session.progress();
            float ratio = resting ? (session.rest() - now) / (float) session.restTotalMs() : sets[1] == 0 ? 0 : sets[0] / (float) sets[1];
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth(dp(resting ? 6 : 4));
            paint.setStrokeCap(Paint.Cap.ROUND);
            paint.setColor(PANEL);
            canvas.drawArc(inset, inset, size - inset, size - inset, -90, 360, false, paint);
            paint.setColor(resting ? CYAN : ratio >= 1 ? GREEN : PINK);
            canvas.drawArc(inset, inset, size - inset, size - inset, -90, 360 * Math.max(0, Math.min(1, ratio)), false, paint);
            LiveSession.Target set = hub.target();
            if (set == null) return;
            String dots = LiveSession.dots(set);
            int count = Math.min(12, dots.length());
            paint.setStyle(Paint.Style.FILL);
            for (int i = 0; i < count; i++) {
                double angle = Math.toRadians(90 - (i - (count - 1) / 2.0) * 6);
                float r = size / 2 - dp(13);
                char state = dots.charAt(i);
                paint.setColor(state == 'd' ? GREEN : state == 'c' ? PINK : state == 'w' ? ORANGE : BORDER);
                canvas.drawCircle(size / 2 + (float) (r * Math.cos(angle)), size / 2 + (float) (r * Math.sin(angle)), dp(state == 'c' ? 3 : 2.2f), paint);
            }
        }
    }

    /* Small helpers */

    private static int zone(int pulse, int max) {
        if (max < 120) return WHITE; // No age or measured maximum, so no zone.
        double part = pulse / (double) max;
        return part >= .9 ? PINK : part >= .8 ? ORANGE : part >= .7 ? CYAN : part >= .6 ? GREEN : MUTED;
    }
    private void face(TextView view, String number, String unit, boolean selected) {
        android.text.SpannableString text = new android.text.SpannableString(number + "\n" + unit);
        text.setSpan(new android.text.style.RelativeSizeSpan(.5f), number.length(), text.length(), 0);
        view.setTextSize(number.length() > 4 ? 19 : 23);
        view.setText(text);
        view.setTextColor(selected ? PINK : WHITE);
        view.setBackground(shape(selected ? 0xff2c1833 : 0, selected ? PINK : 0, 14));
        view.setSelected(selected);
    }
    private TextView value(LinearLayout box, float weight, Runnable tapped) {
        TextView view = text(box, 23, WHITE, true);
        view.setLineSpacing(0, .86f);
        view.setMinHeight(dp(54));
        view.setPadding(0, dp(4), 0, dp(4));
        view.setLayoutParams(new LinearLayout.LayoutParams(0, -2, weight));
        view.setOnClickListener(v -> tapped.run());
        return view;
    }
    private LinearLayout column(LinearLayout box) {
        LinearLayout view = new LinearLayout(this);
        view.setOrientation(LinearLayout.VERTICAL);
        view.setGravity(Gravity.CENTER_HORIZONTAL);
        if (box != null) box.addView(view, new LinearLayout.LayoutParams(-1, -2));
        return view;
    }
    private LinearLayout row(LinearLayout box) {
        LinearLayout view = new LinearLayout(this);
        view.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, -2);
        params.setMargins(0, dp(4), 0, dp(4));
        box.addView(view, params);
        return view;
    }
    private TextView text(LinearLayout box, int size, int color, boolean strong) {
        TextView view = new TextView(this);
        view.setTextSize(size);
        view.setTextColor(color);
        view.setGravity(Gravity.CENTER);
        if (strong) view.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        box.addView(view, new LinearLayout.LayoutParams(-2, -2));
        return view;
    }
    private static GradientDrawable shape(int color, int stroke, float radius) {
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(color);
        shape.setCornerRadius(radius * android.content.res.Resources.getSystem().getDisplayMetrics().density);
        if (stroke != 0) shape.setStroke(Math.round(1.5f * android.content.res.Resources.getSystem().getDisplayMetrics().density), stroke);
        return shape;
    }
    private void size(View view, int width, int height) {
        LinearLayout.LayoutParams params = (LinearLayout.LayoutParams) view.getLayoutParams();
        params.width = width;
        params.height = height;
        view.setLayoutParams(params);
    }
    private TextView button(LinearLayout box, String title, int height, int color, int ink, Runnable tapped, boolean repeats) {
        TextView view = text(box, repeats ? 24 : 14, ink, true);
        view.setText(title);
        view.setMinHeight(dp(height));
        view.setMinWidth(dp(height));
        view.setPadding(dp(repeats ? 4 : 14), 0, dp(repeats ? 4 : 14), 0);
        view.setBackground(new RippleDrawable(android.content.res.ColorStateList.valueOf(0x55ffffff), shape(color, 0, height / 2f), null));
        LinearLayout.LayoutParams params = (LinearLayout.LayoutParams) view.getLayoutParams();
        params.setMargins(dp(3), dp(3), dp(3), dp(3));
        view.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            tapped.run();
        });
        if (repeats) {
            Runnable[] again = new Runnable[1];
            again[0] = () -> {
                if (!view.isPressed()) return;
                tapped.run();
                handler.postDelayed(again[0], 120);
            };
            view.setOnLongClickListener(v -> { again[0].run(); return true; });
            view.setContentDescription(title.equals("+") ? local("More", "Mais") : local("Less", "Menos"));
        }
        view.setAccessibilityDelegate(new View.AccessibilityDelegate() {
            @Override public void onInitializeAccessibilityNodeInfo(View host, android.view.accessibility.AccessibilityNodeInfo info) {
                super.onInitializeAccessibilityNodeInfo(host, info);
                info.setClassName(android.widget.Button.class.getName());
            }
        });
        return view;
    }
    private static void show(View view, boolean on) { view.setVisibility(on ? View.VISIBLE : View.GONE); }
    private static String clock(long seconds) {
        long s = Math.max(0, seconds);
        return s >= 3600 ? String.format(Locale.ROOT, "%d:%02d:%02d", s / 3600, s / 60 % 60, s % 60) : String.format(Locale.ROOT, "%d:%02d", s / 60, s % 60);
    }
    private String local(String english, String portuguese) {
        String language = hub.session().json().optString("language");
        boolean pt = language.isEmpty() ? getResources().getConfiguration().getLocales().get(0).getLanguage().equals("pt") : language.equals("pt-BR");
        return pt ? portuguese : english;
    }
    private int dp(float value) { return Math.round(value * getResources().getDisplayMetrics().density); }
}
