#define UNICODE
#define _UNICODE
#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
#include <windows.h>
#include <shobjidl.h>
#include <shlwapi.h>
#include <new>
#include <string>

// {79814209-818A-4DFD-B6B1-ABF06C8B7AF2}
static constexpr CLSID ClassID = {0x79814209,0x818a,0x4dfd,{0xb6,0xb1,0xab,0xf0,0x6c,0x8b,0x7a,0xf2}};
static HMODULE module;
static LONG objects = 0;

BOOL WINAPI DllMain(HINSTANCE instance, DWORD reason, LPVOID) {
    if (reason == DLL_PROCESS_ATTACH) module = instance;
    return TRUE;
}
static std::wstring executable() {
    wchar_t path[32768];
    DWORD size = GetModuleFileNameW(module, path, 32768);
    std::wstring filename(path, size);
    return filename.substr(0,filename.find_last_of(L'\\')+1) + L"alg-convert.exe";
}
static HRESULT launch(std::wstring& line) {
    STARTUPINFOW startup{};
    startup.cb = sizeof(startup);
    PROCESS_INFORMATION child{};
    if (!CreateProcessW(executable().c_str(), line.data(), nullptr, nullptr, FALSE, 0, nullptr, nullptr, &startup, &child))
        return HRESULT_FROM_WIN32(GetLastError());
    CloseHandle(child.hProcess); CloseHandle(child.hThread);
    return S_OK;
}

template <class T> class Object : public T {
    LONG refs = 1;
public:
    Object() { InterlockedIncrement(&objects); }
    virtual ~Object() { InterlockedDecrement(&objects); }
    ULONG STDMETHODCALLTYPE AddRef() override { return InterlockedIncrement(&refs); }
    ULONG STDMETHODCALLTYPE Release() override {
        LONG remaining = InterlockedDecrement(&refs);
        if (remaining == 0) delete this;
        return remaining;
    }
    HRESULT STDMETHODCALLTYPE QueryInterface(REFIID iid, void** result) override {
        if (!result) return E_POINTER;
        *result = nullptr;
        if (iid != IID_IUnknown && iid != __uuidof(T)) return E_NOINTERFACE;
        *result = static_cast<T*>(this); AddRef(); return S_OK;
    }
};

class Convert final : public Object<IExplorerCommand> {
public:
    HRESULT STDMETHODCALLTYPE GetTitle(IShellItemArray*, PWSTR* out) override { return SHStrDupW(L"تحويل بواسطة ALG-CONVERT", out); }
    HRESULT STDMETHODCALLTYPE GetIcon(IShellItemArray*, PWSTR* out) override {
        try { return SHStrDupW((executable()+L",0").c_str(),out); } catch (...) {return E_OUTOFMEMORY;}
    }
    HRESULT STDMETHODCALLTYPE GetToolTip(IShellItemArray*, PWSTR* out) override { *out = nullptr; return E_NOTIMPL; }
    HRESULT STDMETHODCALLTYPE GetCanonicalName(GUID* out) override { *out = ClassID; return S_OK; }
    HRESULT STDMETHODCALLTYPE GetState(IShellItemArray*, BOOL, EXPCMDSTATE* state) override { *state = ECS_ENABLED; return S_OK; }
    HRESULT STDMETHODCALLTYPE GetFlags(EXPCMDFLAGS* flags) override { *flags = ECF_DEFAULT; return S_OK; }
    HRESULT STDMETHODCALLTYPE EnumSubCommands(IEnumExplorerCommand** out) override { *out = nullptr; return E_NOTIMPL; }
    HRESULT STDMETHODCALLTYPE Invoke(IShellItemArray* items, IBindCtx*) override {
        if (!items) return E_INVALIDARG;
        try {
            DWORD count = 0;
            HRESULT hr = items->GetCount(&count);
            if (FAILED(hr)) return hr;
            const std::wstring prefix = L"\"" + executable() + L"\" --wheel";
            auto line = prefix;
            for (DWORD i = 0; i < count; i++) {
                IShellItem* item = nullptr;
                if (FAILED(items->GetItemAt(i,&item))) continue;
                PWSTR path = nullptr;
                hr = item->GetDisplayName(SIGDN_FILESYSPATH,&path);
                item->Release();
                if (FAILED(hr) || !path) continue;
                auto arg = std::wstring(L" \"") + path + L"\"";
                CoTaskMemFree(path);
                if (line.size() + arg.size() > 32000 && line != prefix) {
                    if (FAILED(hr = launch(line))) return hr;
                    line = prefix;
                }
                line += arg;
            }
            return line == prefix ? S_FALSE : launch(line);
        } catch (...) {return E_OUTOFMEMORY;}
    }
};

class Factory final : public Object<IClassFactory> {
public:
    HRESULT STDMETHODCALLTYPE CreateInstance(IUnknown* outer, REFIID iid, void** result) override {
        if (outer) return CLASS_E_NOAGGREGATION;
        auto object = new (std::nothrow) Convert;
        if (!object) return E_OUTOFMEMORY;
        auto hr = object->QueryInterface(iid, result);
        object->Release(); return hr;
    }
    HRESULT STDMETHODCALLTYPE LockServer(BOOL lock) override {
        if (lock) InterlockedIncrement(&objects); else InterlockedDecrement(&objects);
        return S_OK;
    }
};

// Keep the SDK's COM declarations intact and export the x64 entry points at link time.
#pragma comment(linker, "/export:DllCanUnloadNow")
#pragma comment(linker, "/export:DllGetClassObject")
STDAPI DllCanUnloadNow() {return objects == 0 ? S_OK : S_FALSE;}
STDAPI DllGetClassObject(REFCLSID clsid, REFIID iid, void** result) {
    if (clsid != ClassID) return CLASS_E_CLASSNOTAVAILABLE;
    auto factory = new (std::nothrow) Factory;
    if (!factory) return E_OUTOFMEMORY;
    auto hr = factory->QueryInterface(iid, result);
    factory->Release(); return hr;
}