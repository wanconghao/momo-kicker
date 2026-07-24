package com.momo.kicker;

import android.content.Context;
import android.app.AndroidAppHelper;
import de.robv.android.xposed.*;
import de.robv.android.xposed.callbacks.XC_LoadPackage;
import java.util.*;

public class HookMain implements IXposedHookLoadPackage {
    
    private static Set<String> kickedSet = new HashSet<>();
    private static Set<String> whiteList = new HashSet<>();
    private static boolean enabled = true;
    private static boolean kickFemale = true;
    
    @Override
    public void handleLoadPackage(XC_LoadPackage.LoadPackageParam lpparam) {
        if (!lpparam.packageName.equals("com.immomo.momo")) return;
        
        // 加载配置
        loadConfig();
        
        // 1. Hook 新成员加入
        hookMemberJoin(lpparam);
        
        // 2. Hook 踢人方法（确认签名）
        findKickMethods(lpparam);
        
        // 3. Hook 成员列表更新  
        hookMemberListUpdate(lpparam);
    }
    
    private void hookMemberJoin(XC_LoadPackage.LoadPackageParam lpparam) {
        // Hook onMemberJoinChannel
        try {
            XposedHelpers.findAndHookMethod(
                "com.immomo.vchat.VChatRoomManager",
                lpparam.classLoader,
                "onMemberJoinChannel",
                new XC_MethodHook() {
                    @Override
                    protected void beforeHookedMethod(MethodHookParam param) {
                        if (!enabled) return;
                        Object uid = param.args.length > 0 ? param.args[0] : null;
                        if (uid != null) {
                            handleNewMember(uid.toString(), lpparam);
                        }
                    }
                }
            );
        } catch (Exception e) {
            XposedBridge.log("[MomoKicker] Hook onMemberJoinChannel 失败: " + e);
        }
        
        // Hook onUserJoined
        try {
            XposedHelpers.findAndHookMethod(
                "com.immomo.vchat.VChatRoomPresenter",
                lpparam.classLoader,
                "onUserJoined",
                new XC_MethodHook() {
                    @Override
                    protected void beforeHookedMethod(MethodHookParam param) {
                        if (!enabled) return;
                        for (Object arg : param.args) {
                            if (arg != null) {
                                handleNewMember(arg.toString(), lpparam);
                            }
                        }
                    }
                }
            );
        } catch (Exception e) {}
    }
    
    private void handleNewMember(String uid, XC_LoadPackage.LoadPackageParam lpparam) {
        // 已踢过或白名单
        if (kickedSet.contains(uid) || whiteList.contains(uid)) return;
        
        // 判断性别
        if (kickFemale && !isFemale(uid, lpparam)) return;
        
        // 执行踢人
        kickedSet.add(uid);
        kickUser(uid, lpparam);
    }
    
    private boolean isFemale(String uid, XC_LoadPackage.LoadPackageParam lpparam) {
        try {
            Class<?> helper = lpparam.classLoader.loadClass(
                "com.immomo.momo.UserProfileHelper");
            Object userInfo = XposedHelpers.callStaticMethod(helper, 
                "getUserInfo", uid);
            if (userInfo != null) {
                int gender = XposedHelpers.callMethod(userInfo, "getGender");
                return gender == 1; // 1=女
            }
        } catch (Exception e) {}
        return false; // 无法判断就不踢
    }
    
    private void kickUser(String uid, XC_LoadPackage.LoadPackageParam lpparam) {
        String[] apis = {
            "com.immomo.vchat.VChatRoomManager",
            "com.immomo.vchat.VChatRoomSettingsPresenter",
            "com.immomo.vchat.VChatSuperRoomService"
        };
        
        for (String clsName : apis) {
            try {
                Class<?> clazz = lpparam.classLoader.loadClass(clsName);
                XposedHelpers.callMethod(clazz, "onKickOutUser", uid);
                XposedBridge.log("[MomoKicker] 已踢出: " + uid + " 通过 " + clsName);
                return;
            } catch (Exception e) {}
        }
    }
    
    private void findKickMethods(XC_LoadPackage.LoadPackageParam lpparam) {
        String[] classes = {
            "com.immomo.vchat.VChatRoomSettingsPresenter",
            "com.immomo.vchat.VChatRoomManager",
            "com.immomo.vchat.VChatSuperRoomService"
        };
        for (String cls : classes) {
            try {
                Class<?> clazz = lpparam.classLoader.loadClass(cls);
                for (java.lang.reflect.Method m : clazz.getDeclaredMethods()) {
                    if (m.getName().toLowerCase().contains("kick") ||
                        m.getName().toLowerCase().contains("remove")) {
                        XposedBridge.log("[MomoKicker] 发现API: " + cls + " -> " + m);
                    }
                }
            } catch (Exception e) {}
        }
    }
    
    private void hookMemberListUpdate(XC_LoadPackage.LoadPackageParam lpparam) {
        try {
            XposedHelpers.findAndHookMethod(
                "com.immomo.vchat.VChatMemberList",
                lpparam.classLoader,
                "onMemberListUpdate",
                new XC_MethodHook() {
                    @Override
                    protected void afterHookedMethod(MethodHookParam param) {
                        scanAndKick(lpparam);
                    }
                }
            );
        } catch (Exception e) {}
    }
    
    private void scanAndKick(XC_LoadPackage.LoadPackageParam lpparam) {
        try {
            Class<?> listClass = lpparam.classLoader.loadClass(
                "com.immomo.vchat.VChatMemberList");
            Object list = XposedHelpers.callStaticMethod(listClass, "getInstance");
            if (list != null) {
                Object members = XposedHelpers.callMethod(list, "getMemberList");
                int size = (int) XposedHelpers.callMethod(members, "size");
                for (int i = 0; i < size; i++) {
                    Object member = XposedHelpers.callMethod(members, "get", i);
                    Object uid = XposedHelpers.callMethod(member, "getUid");
                    if (uid != null) handleNewMember(uid.toString(), lpparam);
                }
            }
        } catch (Exception e) {}
    }
    
    private void loadConfig() {
        // 从 SharedPreferences 加载配置
        try {
            Context ctx = AndroidAppHelper.currentApplication();
            if (ctx != null) {
                var prefs = ctx.getSharedPreferences("momo_kicker", 0);
                enabled = prefs.getBoolean("enabled", true);
                kickFemale = prefs.getBoolean("kick_female", true);
                String wl = prefs.getString("whitelist", "");
                if (!wl.isEmpty()) {
                    whiteList.addAll(Arrays.asList(wl.split(",")));
                }
            }
        } catch (Exception e) {}
    }
    
    public static Set<String> getWhiteList() { return whiteList; }
    public static boolean isEnabled() { return enabled; }
    public static boolean isKickFemale() { return kickFemale; }
}
