// ================================================================
// momo_kicker_autojs.js — 陌陌聊天室自动踢人（AutoJS6 + ROOT）
// 需要: AutoJS6, ROOT权限, 无障碍服务
// ================================================================

"use strict";

// ================== 配置 ==================
var CONFIG = {
    whiteList: [],            // 白名单用户ID
    whiteNames: ["管理员"],   // 白名单昵称关键词
    kickFemale: true,         // 仅踢女性
    detectInterval: 3000,     // 检测间隔(ms)
    useRootTap: true,         // 使用ROOT的input tap（更快）
};

var kickedSet = {};
var isRunning = false;

// ================== UI 界面 ==================
ui.layout(
    <vertical padding="16">
        <text text="陌陌自动踢人" textSize="20sp" gravity="center" 
              textStyle="bold" margin="0 0 0 16"/>
        
        <horizontal>
            <text text="运行状态: " textSize="16sp"/>
            <text id="statusText" text="未启动" textSize="16sp" textColor="red"/>
        </horizontal>
        
        <switch id="enableSwitch" text="启用自动踢人" checked="true" margin="8 0"/>
        <switch id="femaleSwitch" text="仅踢女性用户" checked="{{CONFIG.kickFemale}}" margin="8 0"/>
        
        <text text="白名单(用户ID用逗号分隔):" textSize="14sp" margin="8 8 0 0"/>
        <input id="whiteListInput" text="{{CONFIG.whiteList.join(',')}}" 
               hint="100001,100002" margin="0 4"/>
        
        <horizontal gravity="center" margin="16 0">
            <button id="startBtn" text="启动监控" w="120" h="44"/>
            <button id="stopBtn" text="停止监控" w="120" h="44" margin="16 0"/>
        </horizontal>
        
        <text text="运行日志:" textSize="14sp" margin="0 8 0 0"/>
        <scroll h="200">
            <text id="logText" text="" textSize="12sp"/>
        </scroll>
    </vertical>
);

function log(msg) {
    var time = new Date().toLocaleTimeString();
    var text = ui.logText.getText();
    ui.logText.setText(text + "\n[" + time + "] " + msg);
    console.log(msg);
}

ui.enableSwitch.setOnCheckedChangeListener(function(view, isChecked) {
    CONFIG.enabled = isChecked;
});

ui.femaleSwitch.setOnCheckedChangeListener(function(view, isChecked) {
    CONFIG.kickFemale = isChecked;
    log("仅踢女性: " + (isChecked ? "开启" : "关闭"));
});

ui.startBtn.click(function() {
    if (isRunning) {
        log("已经在运行中");
        return;
    }
    
    // 读取配置
    CONFIG.kickFemale = ui.femaleSwitch.isChecked();
    CONFIG.enabled = ui.enableSwitch.isChecked();
    var wlText = ui.whiteListInput.getText().toString().trim();
    CONFIG.whiteList = wlText ? wlText.split(",").map(function(s) { return s.trim(); }) : [];
    
    log("=== 启动监控 ===");
    log("仅踢女性: " + CONFIG.kickFemale);
    log("白名单: " + JSON.stringify(CONFIG.whiteList));
    
    startMonitoring();
});

ui.stopBtn.click(function() {
    stopMonitoring();
});

// ================== 核心逻辑 ==================

function startMonitoring() {
    isRunning = true;
    ui.statusText.setText("运行中");
    ui.statusText.setTextColor(colors.parseColor("#00AA00"));
    
    // 开启无障碍
    auto.waitFor();
    
    // 启动监控循环
    monitorLoop();
}

function stopMonitoring() {
    isRunning = false;
    ui.statusText.setText("已停止");
    ui.statusText.setTextColor(colors.parseColor("red"));
    log("监控已停止");
}

function monitorLoop() {
    if (!isRunning) return;
    
    // 检查是否在聊天室界面
    var chatRoom = findChatRoom();
    if (chatRoom) {
        log("检测到聊天室界面");
        processMembers();
    }
    
    // 循环检测
    setTimeout(monitorLoop, CONFIG.detectInterval);
}

function findChatRoom() {
    // 通过界面特征判断是否在聊天室
    // 陌陌聊天室通常有特定的标题或控件
    var title = textMatches(/.*(?:聊天室|房间|VChat|语音).*/)
        .findOne(1000);
    return title ? true : false;
}

function processMembers() {
    // 获取成员列表控件
    var memberList = className("android.widget.ListView")
        .className("android.support.v7.widget.RecyclerView")
        .findOne(2000);
    
    if (!memberList) {
        log("未找到成员列表");
        return;
    }
    
    // 滚动并收集所有成员
    var members = collectMembers(memberList);
    log("当前成员数: " + members.length);
    
    members.forEach(function(member, index) {
        if (!isRunning) return;
        try {
            checkAndKick(member, index);
        } catch(e) {
            log("处理成员出错: " + e);
        }
    });
}

function collectMembers(listView) {
    var members = [];
    var maxScroll = 10;
    
    for (var i = 0; i < maxScroll; i++) {
        // 获取当前可见的成员项
        var items = listView.children();
        items.forEach(function(item) {
            // 提取用户信息
            var nameView = item.findOne(textMatches(/./));
            if (nameView) {
                var name = nameView.getText();
                if (name && !members.some(function(m) { return m.name === name; })) {
                    members.push({
                        name: name,
                        view: item,
                        bounds: item.bounds(),
                        isFemale: checkFemale(item)
                    });
                }
            }
        });
        
        // 向下滚动
        listView.scrollForward();
        sleep(500);
        
        // 检测是否到底
        if (!listView.canScrollForward()) break;
    }
    
    return members;
}

function checkFemale(itemView) {
    // 检查女性标识（陌陌中女性有粉色性别图标）
    // 方法1: 找粉色系的图标/标签
    var femaleIndicator = itemView.findOne(
        idMatches(/.*female.*|.*gender.*|.*sex.*/)
    );
    if (femaleIndicator) return true;
    
    // 方法2: 通过图片颜色判断（如果有粉色图标）
    try {
        var img = itemView.findOne(className("android.widget.ImageView"));
        if (img) {
            var bounds = img.bounds();
            var screen = captureScreen();
            if (screen) {
                var color = images.pixel(screen, bounds.centerX(), bounds.centerY());
                // 粉色系: R>200, G<150, B>180
                var r = colors.red(color);
                var g = colors.green(color);
                var b = colors.blue(color);
                if (r > 180 && g < 160 && b > 170) return true;
                // 蓝色系(男性): R<100, G<150, B>200
                if (r < 120 && g < 170 && b > 190) return false;
            }
        }
    } catch(e) {}
    
    // 方法3: 默认识别
    return false;
}

function checkAndKick(member, index) {
    // 检查白名单
    if (CONFIG.whiteList.indexOf(member.name) >= 0) {
        log("白名单跳过: " + member.name);
        return;
    }
    
    // 检查昵称白名单
    for (var i = 0; i < CONFIG.whiteNames.length; i++) {
        if (member.name.indexOf(CONFIG.whiteNames[i]) >= 0) {
            log("昵称白名单跳过: " + member.name);
            return;
        }
    }
    
    // 检查是否已踢
    if (kickedSet[member.name]) return;
    
    // 检查性别
    if (CONFIG.kickFemale && !member.isFemale) {
        log("非女性跳过: " + member.name);
        return;
    }
    
    // 执行踢出
    kickedSet[member.name] = true;
    log("发现目标: " + member.name + (member.isFemale ? " (女性)" : ""));
    
    executeKick(member);
}

function executeKick(member) {
    log("开始踢出: " + member.name);
    
    // 步骤1: 点击成员（打开管理菜单）
    if (CONFIG.useRootTap && shell) {
        // 使用ROOT的input tap（更真实）
        var x = member.bounds.centerX();
        var y = member.bounds.centerY();
        shell("input tap " + x + " " + y, true);
    } else {
        member.view.click();
    }
    sleep(800);
    
    // 步骤2: 查找并点击"踢出"按钮
    var kickBtn = textMatches(/踢出|移除|删除|移出/)
        .findOne(2000);
    
    if (kickBtn) {
        if (CONFIG.useRootTap && shell) {
            var b = kickBtn.bounds();
            shell("input tap " + b.centerX() + " " + b.centerY(), true);
        } else {
            kickBtn.click();
        }
        sleep(500);
        
        // 步骤3: 确认弹窗
        var confirmBtn = textMatches(/确定|确认|是/)
            .findOne(2000);
        
        if (confirmBtn) {
            if (CONFIG.useRootTap && shell) {
                var b = confirmBtn.bounds();
                shell("input tap " + b.centerX() + " " + b.centerY(), true);
            } else {
                confirmBtn.click();
            }
            log("踢出成功: " + member.name);
            sleep(1000);
        }
    } else {
        // 可能踢出按钮在下一级菜单
        // 尝试长按
        if (CONFIG.useRootTap && shell) {
            var x = member.bounds.centerX();
            var y = member.bounds.centerY();
            shell("input swipe " + x + " " + y + " " + x + " " + y + " 800", true);
        } else {
            member.view.longClick();
        }
        sleep(1000);
        
        var kickBtn2 = textMatches(/踢出|移除/)
            .findOne(2000);
        if (kickBtn2) {
            if (CONFIG.useRootTap && shell) {
                var b = kickBtn2.bounds();
                shell("input tap " + b.centerX() + " " + b.centerY(), true);
            } else {
                kickBtn2.click();
            }
            sleep(500);
            
            var confirmBtn2 = textMatches(/确定|确认/)
                .findOne(2000);
            if (confirmBtn2) {
                if (CONFIG.useRootTap && shell) {
                    var b = confirmBtn2.bounds();
                    shell("input tap " + b.centerX() + " " + b.centerY(), true);
                } else {
                    confirmBtn2.click();
                }
                log("长按踢出成功: " + member.name);
                sleep(1000);
            }
        } else {
            log("未找到踢出按钮: " + member.name);
        }
    }
}

// ================== 工具 ==================

// 检查ROOT权限
if (CONFIG.useRootTap) {
    try {
        var result = shell("echo test", true);
        if (result.code === 0) {
            log("ROOT权限可用，将使用快速点击模式");
        } else {
            log("ROOT权限不可用，切换到无障碍点击");
            CONFIG.useRootTap = false;
        }
    } catch(e) {
        log("ROOT权限获取失败: " + e);
        CONFIG.useRootTap = false;
    }
}

log("脚本加载完成");
log("提示: 进入陌陌聊天室后点击「启动监控」");
