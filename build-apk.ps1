# CatTimetable 构建脚本（无需 Gradle）
#
# 需要准备的环境变量（见 README「构建 APK」）：
#   CAT_TIMETABLE_TOOLCHAIN  工具链根目录（内含 jdk/ 与 sdk/）；默认 <repo>/.toolchain
#   CAT_TIMETABLE_KEYSTORE   签名 keystore 路径；默认 <repo>/keys/timetable-release.jks
#   CAT_TIMETABLE_KEYSTORE_PASS   keystore 密码（必填，不写入仓库）
#   CAT_TIMETABLE_KEY_PASS        key 密码（可选，默认同 keystore 密码）
#   ANDROID_HOME / ANDROID_SDK_ROOT 可选：已有 Android SDK 时（需 platforms/android-34、build-tools/34.0.0）
#   JAVA_HOME 可选：已有 JDK 17 时
$ErrorActionPreference = 'Continue'
$proj = $PSScriptRoot
$base = $env:CAT_TIMETABLE_TOOLCHAIN
if (-not $base) { $base = Join-Path $proj '.toolchain' }
if (-not (Test-Path -LiteralPath $base)) {
  throw "未找到工具链目录：$base。请设置 CAT_TIMETABLE_TOOLCHAIN 指向含 jdk/ 与 sdk/ 的目录（见 README）。"
}
$app = Join-Path $proj 'app'

$env:JAVA_HOME = if ($env:JAVA_HOME -and (Test-Path -LiteralPath $env:JAVA_HOME)) { $env:JAVA_HOME } else {
  $jdkDirs = @(Get-ChildItem -LiteralPath (Join-Path $base 'jdk') -Directory -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName })
  if ($jdkDirs) { $jdkDirs[0] } else { '' }
}
if (-not $env:JAVA_HOME) { throw '未找到 JDK：请设置 JAVA_HOME，或在 CAT_TIMETABLE_TOOLCHAIN 下放 jdk/ 目录。' }
$env:PATH = "$env:JAVA_HOME\bin;$env:PATH"

$sdk = $env:ANDROID_HOME
if (-not $sdk) { $sdk = $env:ANDROID_SDK_ROOT }
if (-not $sdk -or -not (Test-Path -LiteralPath $sdk)) { $sdk = Join-Path $base 'sdk' }
$androidJar = Join-Path $sdk 'platforms\android-34\android.jar'
$buildTools = Join-Path $sdk 'build-tools\34.0.0'
$aapt2 = Join-Path $buildTools 'aapt2.exe'
$zipalign = Join-Path $buildTools 'zipalign.exe'
$apksigner = Join-Path $buildTools 'apksigner.bat'
$d8 = Join-Path $buildTools 'd8.bat'
$javac = Join-Path $env:JAVA_HOME 'bin\javac.exe'
$jar = Join-Path $env:JAVA_HOME 'bin\jar.exe'
$keytool = Join-Path $env:JAVA_HOME 'bin\keytool.exe'
if (-not (Test-Path -LiteralPath $androidJar)) { throw "未找到 android.jar：$androidJar（需要 Android SDK 34 平台）。" }
$build = Join-Path $proj 'build'
$gen = Join-Path $build 'gen'
$obj = Join-Path $build 'obj'
$dex = Join-Path $build 'dex'
$compiled = Join-Path $build 'compiled.zip'
$unsigned = Join-Path $build 'unsigned.apk'
$normalized = Join-Path $build 'unsigned-normalized.apk'
$unalignedDex = Join-Path $build 'unsigned-with-dex.apk'
$aligned = Join-Path $build 'aligned.apk'
$keystore = if ($env:CAT_TIMETABLE_KEYSTORE) { $env:CAT_TIMETABLE_KEYSTORE } else { Join-Path $proj 'keys\timetable-release.jks' }
$outApk = Join-Path $build 'CourseTimetable.apk'

$storePass = $env:CAT_TIMETABLE_KEYSTORE_PASS
$keyPass = $env:CAT_TIMETABLE_KEY_PASS
if (-not $storePass) { throw '未设置签名密码：请设置环境变量 CAT_TIMETABLE_KEYSTORE_PASS（不要写进仓库）。' }
if (-not $keyPass) { $keyPass = $storePass }
$alias = 'timetable'

if (Test-Path -LiteralPath $build) { Remove-Item -LiteralPath $build -Recurse -Force }
New-Item -ItemType Directory -Path $gen, $obj, $dex -Force | Out-Null

& $aapt2 compile --dir (Join-Path $app 'res') -o $compiled 2>&1 | Out-String | Write-Output
if ($LASTEXITCODE -ne 0) { throw "aapt2 compile failed: $LASTEXITCODE" }

& $aapt2 link `
  -o $unsigned `
  -I $androidJar `
  --manifest (Join-Path $app 'AndroidManifest.xml') `
  --java $gen `
  --auto-add-overlay `
  -A (Join-Path $app 'assets') `
  --min-sdk-version 23 `
  --target-sdk-version 34 `
  --version-code 185 `
  --version-name '1.0.2' `
  $compiled 2>&1 | Out-String | Write-Output
if ($LASTEXITCODE -ne 0) { throw "aapt2 link failed: $LASTEXITCODE" }

$normalizePy = Join-Path $proj 'tools\normalize_apk_paths.py'
$py = if ($env:CAT_TIMETABLE_PYTHON) { $env:CAT_TIMETABLE_PYTHON } else { 'python' }
& $py $normalizePy $unsigned $normalized 2>&1 | Out-String | Write-Output
if ($LASTEXITCODE -ne 0) { throw "APK asset path normalization failed: $LASTEXITCODE" }

$rJava = Get-ChildItem -LiteralPath $gen -Recurse -Filter 'R.java' | Select-Object -First 1
if (-not $rJava) { throw 'R.java was not generated' }
$srcFiles = Get-ChildItem -LiteralPath (Join-Path $app 'src') -Recurse -Filter '*.java' | ForEach-Object { $_.FullName }
& $javac -encoding UTF-8 -source 8 -target 8 -Xlint:-options -classpath $androidJar -d $obj $srcFiles $rJava.FullName 2>&1 | Out-String | Write-Output
if ($LASTEXITCODE -ne 0) { throw "javac failed: $LASTEXITCODE" }

$classesJar = Join-Path $build 'classes.jar'
& $jar --create --file $classesJar -C $obj . 2>&1 | Out-String | Write-Output
if ($LASTEXITCODE -ne 0) { throw "jar failed: $LASTEXITCODE" }

& $d8 --release --min-api 23 --lib $androidJar --output $dex $classesJar 2>&1 | Out-String | Write-Output
if ($LASTEXITCODE -ne 0) { throw "d8 failed: $LASTEXITCODE" }
if (-not (Test-Path -LiteralPath (Join-Path $dex 'classes.dex'))) { throw 'classes.dex was not generated' }

Copy-Item -LiteralPath $normalized -Destination $unalignedDex -Force
Push-Location $dex
& $jar --update --file $unalignedDex classes.dex 2>&1 | Out-String | Write-Output
Pop-Location
if ($LASTEXITCODE -ne 0) { throw "adding classes.dex failed: $LASTEXITCODE" }

& $zipalign -f 4 $unalignedDex $aligned 2>&1 | Out-String | Write-Output
if ($LASTEXITCODE -ne 0) { throw "zipalign failed: $LASTEXITCODE" }

if (-not (Test-Path -LiteralPath $keystore)) {
  New-Item -ItemType Directory -Path (Split-Path -Parent $keystore) -Force | Out-Null
  & $keytool -genkeypair -v `
    -keystore $keystore `
    -storepass $storePass `
    -alias $alias `
    -keypass $keyPass `
    -keyalg RSA `
    -keysize 2048 `
    -validity 10000 `
    -dname 'CN=CourseKit, OU=CourseKit, O=CourseKit, L=Qinhuangdao, ST=Hebei, C=CN' 2>&1 | Out-String | Write-Output
  if ($LASTEXITCODE -ne 0) { throw "keytool failed: $LASTEXITCODE" }
}

& $apksigner sign --ks $keystore --ks-key-alias $alias --ks-pass "pass:$storePass" --key-pass "pass:$keyPass" --out $outApk $aligned 2>&1 | Out-String | Write-Output
if ($LASTEXITCODE -ne 0) { throw "apksigner failed: $LASTEXITCODE" }

& $apksigner verify --verbose --print-certs $outApk 2>&1 | Out-String | Write-Output
if ($LASTEXITCODE -ne 0) { throw "apksigner verify failed: $LASTEXITCODE" }

Write-Output "APK_BUILT=$outApk"
Write-Output "APK_SIZE=$((Get-Item -LiteralPath $outApk).Length)"
