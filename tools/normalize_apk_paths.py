import sys
import zipfile


def main():
    if len(sys.argv) != 3:
        print("usage: normalize_apk_paths.py <input.apk> <output.apk>")
        return 2
    source, target = sys.argv[1], sys.argv[2]
    with zipfile.ZipFile(source, "r") as src, zipfile.ZipFile(target, "w") as dst:
        for info in src.infolist():
            name = info.filename.replace("\\", "/")
            data = src.read(info.filename)
            entry = zipfile.ZipInfo(name, info.date_time)
            entry.compress_type = info.compress_type
            entry.external_attr = info.external_attr
            entry.internal_attr = info.internal_attr
            entry.create_system = info.create_system
            entry.comment = info.comment
            dst.writestr(entry, data)
    return 0


if __name__ == "__main__":
    sys.exit(main())
