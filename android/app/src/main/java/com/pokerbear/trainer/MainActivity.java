package com.pokerbear.trainer;

import android.os.Build;
import android.os.Bundle;
import android.view.View;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Android 15 and up draws every app under the status and navigation bars. The page is kept between them (and above
        // the keyboard) on every version, with the brand green behind the bars.
        View root = findViewById(android.R.id.content);
        root.setBackgroundColor(getColor(R.color.colorPrimary));
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        // With the three navigation buttons Android laid its own light veil over the green (a grey strip with white
        // buttons on a real phone, 30.12.2026). No veil, and light icons on both bars.
        getWindow().setNavigationBarColor(getColor(R.color.colorPrimary));
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) getWindow().setNavigationBarContrastEnforced(false);
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), root);
        bars.setAppearanceLightNavigationBars(false);
        bars.setAppearanceLightStatusBars(false);
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
            Insets i = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime());
            v.setPadding(i.left, i.top, i.right, i.bottom);
            return WindowInsetsCompat.CONSUMED;
        });
    }
}
