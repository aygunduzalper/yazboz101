package com.yazboz101.app;

import android.annotation.SuppressLint;
import android.annotation.TargetApi;
import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.BitmapRegionDecoder;
import android.graphics.Canvas;
import android.graphics.Insets;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.Gravity;
import android.view.HapticFeedbackConstants;
import android.view.MotionEvent;
import android.view.Surface;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.activity.ComponentActivity;
import androidx.annotation.NonNull;
import androidx.camera.core.Camera;
import androidx.camera.core.CameraSelector;
import androidx.camera.core.FocusMeteringAction;
import androidx.camera.core.ImageCapture;
import androidx.camera.core.ImageCaptureException;
import androidx.camera.core.ImageProxy;
import androidx.camera.core.Preview;
import androidx.camera.core.UseCaseGroup;
import androidx.camera.core.ViewPort;
import androidx.camera.core.resolutionselector.AspectRatioStrategy;
import androidx.camera.core.resolutionselector.ResolutionSelector;
import androidx.camera.lifecycle.ProcessCameraProvider;
import androidx.camera.view.PreviewView;
import androidx.core.content.ContextCompat;

import com.google.common.util.concurrent.ListenableFuture;

import java.io.File;
import java.io.FileOutputStream;
import java.nio.ByteBuffer;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Fotoğrafla sayma için kamera ekranı. Telefonun kendi kamera uygulaması "arka kamerayı aç" isteğini her zaman
 * dinlemediği için uygulama kendi kamerasını açar: hep arka kamera, onay ekranı yok, yalnızca çerçevenin içi kaydedilir.
 * Sonuç: RESULT_OK → fotoğraf photo() dosyasında, GALERI → kullanıcı galeriyi seçti, HATA → kamera açılamadı.
 */
public class CameraActivity extends ComponentActivity {
    static final int GALERI = 2, HATA = 3;
    private static final int MAX = 1600, KREM = 0xfff7f1e1, KOYU = 0xff123f2d, SARI = 0xfff2c14e;

    private final ExecutorService bg = Executors.newSingleThreadExecutor();
    private PreviewView preview;
    private Frame frame;
    private View shutter;
    private ImageView torch;
    private Camera camera;
    private ImageCapture capture;
    private boolean torchOn, busy;

    static File photo(Context c) {
        File dir = new File(c.getCacheDir(), "foto");
        //noinspection ResultOfMethodCallIgnored
        dir.mkdirs();
        return new File(dir, "istaka.jpg");
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        setContentView(buildUi());
        preview.post(this::openCamera); // önizlemenin boyu belli olunca: fotoğraf da aynı alanı kapsar
    }

    @Override
    protected void onDestroy() {
        bg.shutdown();
        super.onDestroy();
    }

    // ---------- kamera ----------

    private void openCamera() {
        ListenableFuture<ProcessCameraProvider> f = ProcessCameraProvider.getInstance(this);
        f.addListener(() -> {
            if (isFinishing() || isDestroyed()) return;
            try {
                ProcessCameraProvider p = f.get();
                if (!p.hasCamera(CameraSelector.DEFAULT_BACK_CAMERA)) { close(HATA); return; }
                ResolutionSelector r = new ResolutionSelector.Builder()
                        .setAspectRatioStrategy(AspectRatioStrategy.RATIO_4_3_FALLBACK_AUTO_STRATEGY).build();
                Preview pv = new Preview.Builder().setResolutionSelector(r).setTargetRotation(Surface.ROTATION_0).build();
                pv.setSurfaceProvider(preview.getSurfaceProvider());
                capture = new ImageCapture.Builder().setResolutionSelector(r).setTargetRotation(Surface.ROTATION_0)
                        .setCaptureMode(ImageCapture.CAPTURE_MODE_MAXIMIZE_QUALITY).build(); // önce netliği bekler
                UseCaseGroup.Builder g = new UseCaseGroup.Builder().addUseCase(pv).addUseCase(capture);
                ViewPort vp = preview.getViewPort();
                if (vp != null) g.setViewPort(vp);
                p.unbindAll();
                camera = p.bindToLifecycle(this, CameraSelector.DEFAULT_BACK_CAMERA, g.build());
                torch.setVisibility(camera.getCameraInfo().hasFlashUnit() ? View.VISIBLE : View.INVISIBLE);
                shutter.setEnabled(true);
                shutter.setAlpha(1f);
            } catch (Exception e) {
                Log.w("Yazboz101", "kamera açılamadı", e);
                close(HATA);
            }
        }, ContextCompat.getMainExecutor(this));
    }

    private void close(int result) {
        setResult(result);
        finish();
    }

    private void toggleTorch() {
        if (camera == null) return;
        torchOn = !torchOn;
        camera.getCameraControl().enableTorch(torchOn);
        torch.setImageTintList(torchOn ? ColorStateList.valueOf(SARI) : null);
        torch.setContentDescription(torchOn ? "Işığı kapat" : "Işığı aç");
    }

    private void shoot(View v) {
        if (busy || capture == null) return;
        busy = true;
        v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
        v.setAlpha(.45f);
        frame.setHint("Telefonu sabit tut…");
        final RectF part = frame.part();
        capture.takePicture(bg, new ImageCapture.OnImageCapturedCallback() {
            @Override
            public void onCaptureSuccess(@NonNull ImageProxy im) {
                boolean ok = false;
                try { save(im, part); ok = true; }
                catch (Exception | OutOfMemoryError e) { Log.w("Yazboz101", "fotoğraf kaydedilemedi", e); }
                finally { im.close(); }
                final int res = ok ? RESULT_OK : HATA;
                runOnUiThread(() -> close(res));
            }

            @Override
            public void onError(@NonNull ImageCaptureException e) {
                Log.w("Yazboz101", "fotoğraf çekilemedi", e);
                runOnUiThread(() -> close(HATA));
            }
        });
    }

    /** Fotoğrafın yalnızca çerçeve içindeki parçasını tam çözünürlükte açar, dik çevirir, en çok MAX piksele indirip kaydeder */
    @SuppressWarnings("deprecation")
    private void save(ImageProxy im, RectF part) throws Exception {
        ByteBuffer b = im.getPlanes()[0].getBuffer();
        byte[] jpg = new byte[b.remaining()];
        b.get(jpg);
        int rot = im.getImageInfo().getRotationDegrees();
        BitmapRegionDecoder d = BitmapRegionDecoder.newInstance(jpg, 0, jpg.length, false);
        Rect r = region(im.getCropRect(), part, rot);
        if (!r.intersect(0, 0, d.getWidth(), d.getHeight())) throw new Exception("alan boş");
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inSampleSize = 1;
        while (Math.max(r.width(), r.height()) / (o.inSampleSize * 2) >= MAX) o.inSampleSize *= 2;
        Bitmap bm = d.decodeRegion(r, o);
        d.recycle();
        float s = Math.min(1f, (float) MAX / Math.max(bm.getWidth(), bm.getHeight()));
        Matrix m = new Matrix();
        m.postScale(s, s);
        m.postRotate(rot);
        bm = Bitmap.createBitmap(bm, 0, 0, bm.getWidth(), bm.getHeight(), m, true);
        try (FileOutputStream f = new FileOutputStream(photo(this))) { bm.compress(Bitmap.CompressFormat.JPEG, 92, f); }
    }

    /** Ekranda görünen (dik) alanın oransal parçasını, kameranın verdiği döndürülmemiş görüntüdeki piksel alanına çevirir */
    static Rect region(Rect c, RectF p, int rot) {
        float l, t, r, b;
        if (rot == 90) { l = p.top; r = p.bottom; t = 1 - p.right; b = 1 - p.left; }
        else if (rot == 180) { l = 1 - p.right; r = 1 - p.left; t = 1 - p.bottom; b = 1 - p.top; }
        else if (rot == 270) { l = 1 - p.bottom; r = 1 - p.top; t = p.left; b = p.right; }
        else { l = p.left; r = p.right; t = p.top; b = p.bottom; }
        return new Rect(Math.round(c.left + l * c.width()), Math.round(c.top + t * c.height()),
                Math.round(c.left + r * c.width()), Math.round(c.top + b * c.height()));
    }

    // ---------- ekran ----------

    private int dp(float v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    @SuppressLint("ClickableViewAccessibility")
    private View buildUi() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(KOYU);

        LinearLayout top = new LinearLayout(this);
        top.setGravity(Gravity.CENTER_VERTICAL);
        top.setPadding(dp(8), 0, dp(8), 0);
        top.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, new int[]{0xff226b4c, 0xff174f38}));
        top.addView(icon(R.drawable.kamera_kapat, "Kapat", v -> close(RESULT_CANCELED)), new LinearLayout.LayoutParams(dp(48), dp(56)));
        TextView title = new TextView(this);
        title.setText("Istakayı çek");
        title.setTextColor(KREM);
        title.setTextSize(19);
        title.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        title.setGravity(Gravity.CENTER);
        top.addView(title, new LinearLayout.LayoutParams(0, dp(56), 1));
        torch = icon(R.drawable.kamera_isik, "Işığı aç", v -> toggleTorch());
        torch.setVisibility(View.INVISIBLE);
        top.addView(torch, new LinearLayout.LayoutParams(dp(48), dp(56)));
        root.addView(top);

        View wood = new View(this);
        wood.setBackgroundColor(0xff8a5a33);
        root.addView(wood, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(8)));

        FrameLayout mid = new FrameLayout(this);
        mid.setBackgroundColor(0xff000000);
        preview = new PreviewView(this);
        preview.setImplementationMode(PreviewView.ImplementationMode.COMPATIBLE);
        preview.setScaleType(PreviewView.ScaleType.FILL_CENTER);
        preview.setOnTouchListener((v, e) -> { // dokunulan yere odaklan
            if (e.getAction() == MotionEvent.ACTION_UP && camera != null) {
                try { camera.getCameraControl().startFocusAndMetering(new FocusMeteringAction.Builder(preview.getMeteringPointFactory().createPoint(e.getX(), e.getY())).build()); }
                catch (Exception ignored) { }
            }
            return true;
        });
        frame = new Frame(this);
        ViewGroup.LayoutParams full = new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        mid.addView(preview, full);
        mid.addView(frame, new ViewGroup.LayoutParams(full));
        root.addView(mid, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));

        FrameLayout bar = new FrameLayout(this);
        shutter = new View(this);
        GradientDrawable ring = new GradientDrawable();
        ring.setShape(GradientDrawable.OVAL);
        ring.setColor(KREM);
        ring.setStroke(dp(5), 0xff8fae9c);
        shutter.setBackground(ring);
        shutter.setContentDescription("Fotoğraf çek");
        shutter.setClickable(true);
        shutter.setFocusable(true);
        shutter.setEnabled(false);
        shutter.setAlpha(.45f);
        shutter.setOnClickListener(this::shoot);
        bar.addView(shutter, new FrameLayout.LayoutParams(dp(76), dp(76), Gravity.CENTER));

        LinearLayout gal = new LinearLayout(this);
        gal.setOrientation(LinearLayout.VERTICAL);
        gal.setGravity(Gravity.CENTER);
        gal.setContentDescription("Galeriden seç");
        ImageView gi = new ImageView(this);
        gi.setImageResource(R.drawable.kamera_galeri);
        gi.setScaleType(ImageView.ScaleType.CENTER);
        GradientDrawable gb = new GradientDrawable();
        gb.setColor(0x1affffff);
        gb.setCornerRadius(dp(16));
        gi.setBackground(gb);
        gal.addView(gi, new LinearLayout.LayoutParams(dp(52), dp(52)));
        TextView gt = new TextView(this);
        gt.setText("Galeri");
        gt.setTextColor(0xffd9ccb0);
        gt.setTextSize(13);
        gt.setPadding(0, dp(4), 0, 0);
        gal.addView(gt);
        gal.setOnClickListener(v -> close(GALERI));
        FrameLayout.LayoutParams gp = new FrameLayout.LayoutParams(dp(76), ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER_VERTICAL | Gravity.START);
        gp.leftMargin = dp(24);
        bar.addView(gal, gp);
        root.addView(bar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(138)));

        if (Build.VERSION.SDK_INT >= 30) insets30(root, top);
        else legacyBars();
        return root;
    }

    @TargetApi(30)
    private void insets30(View root, View top) {
        getWindow().setDecorFitsSystemWindows(false);
        root.setOnApplyWindowInsetsListener((v, ins) -> {
            Insets b = ins.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            top.setPadding(dp(8) + b.left, b.top, dp(8) + b.right, 0);
            v.setPadding(0, 0, 0, b.bottom);
            return WindowInsets.CONSUMED;
        });
    }

    @SuppressWarnings("deprecation")
    private void legacyBars() {
        getWindow().setStatusBarColor(0xff174f38);
        getWindow().setNavigationBarColor(KOYU);
    }

    private ImageView icon(int res, String label, View.OnClickListener l) {
        ImageView v = new ImageView(this);
        v.setImageResource(res);
        v.setScaleType(ImageView.ScaleType.CENTER);
        v.setContentDescription(label);
        v.setOnClickListener(l);
        return v;
    }

    /** Önizlemenin üstündeki ıstaka çerçevesi: dışı karartılır, içi okunur */
    private static class Frame extends View {
        private final Paint dim = new Paint(), line = new Paint(Paint.ANTI_ALIAS_FLAG), pill = new Paint(Paint.ANTI_ALIAS_FLAG), text = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final RectF box = new RectF(), tmp = new RectF();
        private final Path path = new Path();
        private final float d;
        private String hint = "Taşların hepsini çerçeveye sığdır";

        Frame(Context c) {
            super(c);
            d = getResources().getDisplayMetrics().density;
            dim.setColor(0x8008140e);
            line.setColor(KREM);
            line.setStyle(Paint.Style.STROKE);
            line.setStrokeWidth(4 * d);
            line.setStrokeCap(Paint.Cap.ROUND);
            pill.setColor(0xe6123f2d);
            text.setColor(KREM);
            text.setTextSize(15.5f * getResources().getDisplayMetrics().scaledDensity);
            text.setTextAlign(Paint.Align.CENTER);
            text.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        }

        void setHint(String s) { hint = s; invalidate(); }

        /** Kaydedilecek alan, önizlemeye oranla: çerçeve, yanlarda ekranın kenarına kadar, üstte ve altta küçük bir payla */
        RectF part() {
            float pad = box.height() * .05f, h = Math.max(1, getHeight());
            return new RectF(0, Math.max(0, (box.top - pad) / h), 1, Math.min(1, (box.bottom + pad) / h));
        }

        @Override
        protected void onSizeChanged(int w, int h, int ow, int oh) {
            float fw = w - 24 * d, fh = Math.min(fw * .56f, h * .5f), top = (h - fh) / 2 + 14 * d;
            box.set((w - fw) / 2, top, (w + fw) / 2, top + fh);
        }

        @Override
        protected void onDraw(@NonNull Canvas c) {
            float r = 18 * d, k = 30 * d;
            path.rewind();
            path.setFillType(Path.FillType.EVEN_ODD);
            path.addRect(0, 0, getWidth(), getHeight(), Path.Direction.CW);
            path.addRoundRect(box, r, r, Path.Direction.CW);
            c.drawPath(path, dim);
            for (int i = 0; i < 4; i++) { // köşeler
                boolean right = i % 2 == 1, bottom = i > 1;
                float x = right ? box.right : box.left, y = bottom ? box.bottom : box.top, sx = right ? -1 : 1, sy = bottom ? -1 : 1;
                path.rewind();
                path.moveTo(x, y + sy * k);
                path.lineTo(x, y + sy * r);
                path.quadTo(x, y, x + sx * r, y);
                path.lineTo(x + sx * k, y);
                c.drawPath(path, line);
            }
            float tw = text.measureText(hint) / 2 + 16 * d, ph = 38 * d, cy = box.top - 14 * d - ph / 2, cx = getWidth() / 2f;
            tmp.set(cx - tw, cy - ph / 2, cx + tw, cy + ph / 2);
            c.drawRoundRect(tmp, ph / 2, ph / 2, pill);
            c.drawText(hint, cx, cy - (text.ascent() + text.descent()) / 2, text);
        }
    }
}
