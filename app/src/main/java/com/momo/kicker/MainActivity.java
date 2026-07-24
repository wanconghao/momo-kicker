package com.momo.kicker;

import android.app.Activity;
import android.os.Bundle;
import android.widget.*;
import android.view.View;
import android.content.SharedPreferences;

public class MainActivity extends Activity {
    
    private EditText whiteListInput;
    private Switch enableSwitch, femaleSwitch;
    private SharedPreferences prefs;
    
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        
        prefs = getSharedPreferences("momo_kicker", 0);
        
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setPadding(40, 40, 40, 40);
        
        // 标题
        TextView title = new TextView(this);
        title.setText("陌陌踢人设置");
        title.setTextSize(24);
        layout.addView(title);
        
        // 开关
        enableSwitch = new Switch(this);
        enableSwitch.setText("启用自动踢人");
        enableSwitch.setChecked(prefs.getBoolean("enabled", true));
        layout.addView(enableSwitch);
        
        femaleSwitch = new Switch(this);
        femaleSwitch.setText("仅踢女性用户");
        femaleSwitch.setChecked(prefs.getBoolean("kick_female", true));
        layout.addView(femaleSwitch);
        
        // 白名单
        TextView wlLabel = new TextView(this);
        wlLabel.setText("白名单（用逗号分隔用户ID）:");
        layout.addView(wlLabel);
        
        whiteListInput = new EditText(this);
        whiteListInput.setText(prefs.getString("whitelist", ""));
        whiteListInput.setHint("100001,100002");
        layout.addView(whiteListInput);
        
        // 保存按钮
        Button saveBtn = new Button(this);
        saveBtn.setText("保存设置");
        saveBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                saveConfig();
            }
        });
        layout.addView(saveBtn);
        
        setContentView(layout);
    }
    
    private void saveConfig() {
        SharedPreferences.Editor editor = prefs.edit();
        editor.putBoolean("enabled", enableSwitch.isChecked());
        editor.putBoolean("kick_female", femaleSwitch.isChecked());
        editor.putString("whitelist", whiteListInput.getText().toString());
        editor.apply();
        
        Toast.makeText(this, "保存成功！需要重启陌陌生效", Toast.LENGTH_LONG).show();
    }
}
