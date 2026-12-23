# Sayfanın "YazbozAndroid" adıyla çağırdığı işlevler: adları değişmemeli, silinmemeli
-keepclassmembers class com.yazboz101.app.** {
    @android.webkit.JavascriptInterface <methods>;
}
# Play'deki hata kayıtlarında satır numaraları görünsün
-keepattributes SourceFile,LineNumberTable
