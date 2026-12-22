# 발표 슬라이드(docs/발표_2분20초.html)의 '음성과 함께 재생'을 MP4 영상으로 녹화해요.
#
# 실행:  %LOCALAPPDATA%\Programs\Python\Python312\python.exe 영상\영상만들기.py
#   - docs 폴더를 보여 주는 내 컴퓨터 서버가 켜져 있어야 해요 (기본 http://127.0.0.1:8770).
#   - 이 컴퓨터의 Chrome을 화면 없이(헤드리스) 1920×1080으로 따로 띄워요. 평소 Chrome 프로필과는 분리돼요.
#   - Chrome에 들어 있는 녹화 기능(MediaRecorder)으로 화면과 음성을 함께 실시간 녹화해요. 새로 설치하는 것은 없어요.
#   - 결과: 영상\제주플랜B_발표.mp4
import asyncio, base64, json, os, subprocess, sys, tempfile, time, urllib.parse
import aiohttp

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, os.environ.get("PLANB_OUT", "제주플랜B_발표.mp4") if not os.environ.get("PLANB_TEST_SECONDS") else "_시험녹화.mp4")
SERVER = os.environ.get("PLANB_SERVER", "http://127.0.0.1:8770")
# 시연 영상: PLANB_SERVER=http://127.0.0.1:8767 PLANB_PAGE=시연영상.html PLANB_OUT=제주플랜B_시연.mp4
PAGE = SERVER + "/" + urllib.parse.quote(os.environ.get("PLANB_PAGE", "발표_2분20초.html")) + "?record#1"
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
PORT = 9333
W, H = 1920, 1080

RECORD_JS = r"""
(async () => {
  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: { width: %d, height: %d, frameRate: 30 }, audio: false,
    preferCurrentTab: true, selfBrowserSurface: "include" });
  // 이 탭(슬라이드)만 찍어야 해요. 다른 화면이 잡히면 바로 멈추고 아무것도 저장하지 않아요.
  const surf = stream.getVideoTracks()[0].getSettings().displaySurface;
  if (surf !== "browser") { stream.getTracks().forEach(t => t.stop()); throw new Error("탭이 아닌 화면이 잡혔어요: " + surf); }
  // 녹화를 시작하면 Chrome이 '탭 공유 중' 막대를 띄워 화면이 조금 줄어요. 파이썬이 창을 다시 맞출 때까지 기다려요
  window.__captured = true;
  while (!window.__fit) await new Promise(r => setTimeout(r, 50));
  window.__size = stream.getVideoTracks()[0].getSettings();
  const ctx = new AudioContext(); await ctx.resume();
  const src = ctx.createMediaElementSource(PLANB.player.audio);
  const dst = ctx.createMediaStreamDestination();
  src.connect(dst); src.connect(ctx.destination);
  const ms = new MediaStream([...stream.getVideoTracks(), ...dst.stream.getAudioTracks()]);
  const types = ["video/mp4;codecs=avc1.640028,mp4a.40.2", "video/mp4;codecs=avc1,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus"];
  const mime = types.find(t => MediaRecorder.isTypeSupported(t));
  const rec = new MediaRecorder(ms, { mimeType: mime, videoBitsPerSecond: 6000000, audioBitsPerSecond: 128000 });
  window.__mediaRec = rec;   // 시연 무대가 AI 답을 기다리는 동안 녹화를 잠깐 멈출 수 있게
  const chunks = []; rec.ondataavailable = e => e.data.size && chunks.push(e.data);
  window.__rec = { mime, done: false, error: null, startedAt: performance.now() };
  rec.onstop = () => { window.__rec.blob = new Blob(chunks, { type: mime }); window.__rec.done = true;
                       stream.getTracks().forEach(t => t.stop()); };
  rec.start(1000);
  await new Promise(r => setTimeout(r, 1000));          // 시작 전 1초 여유
  PLANB.player.play();
  const btn = document.getElementById("playBtn");
  const LIMIT = %s;   // 시험 녹화면 이 초만큼만 찍어요 (0이면 끝까지)
  await new Promise(r => { const t0 = performance.now(); const iv = setInterval(() => { if (btn.textContent.includes("다시 재생") || (LIMIT && performance.now() - t0 > LIMIT * 1000)) { clearInterval(iv); r(); } }, 200); });
  await new Promise(r => setTimeout(r, 1500));          // 끝난 뒤 1.5초 여유
  rec.stop();
  return mime;
})()
""" % (W, H, os.environ.get("PLANB_TEST_SECONDS", "0"))


class CDP:
    def __init__(self, ws):
        self.ws, self.n, self.wait = ws, 0, {}

    async def reader(self):
        async for msg in self.ws:
            data = json.loads(msg.data)
            if "id" in data and data["id"] in self.wait:
                self.wait.pop(data["id"]).set_result(data)

    async def call(self, method, timeout=60, **params):
        self.n += 1
        fut = asyncio.get_event_loop().create_future()
        self.wait[self.n] = fut
        await self.ws.send_str(json.dumps({"id": self.n, "method": method, "params": params}))
        res = await asyncio.wait_for(fut, timeout)
        if "error" in res:
            raise RuntimeError(f"{method}: {res['error']}")
        return res["result"]

    async def js(self, expr, timeout=60, await_promise=True):
        r = await self.call("Runtime.evaluate", timeout=timeout, expression=expr,
                            awaitPromise=await_promise, returnByValue=True)
        if "exceptionDetails" in r:
            raise RuntimeError("JS 오류: " + json.dumps(r["exceptionDetails"], ensure_ascii=False)[:600])
        return r["result"].get("value")


async def main():
    profile = tempfile.mkdtemp(prefix="planb-rec-")
    proc = subprocess.Popen([
        CHROME, "--headless=new", f"--remote-debugging-port={PORT}", f"--user-data-dir={profile}",
        f"--window-size={W},{H}", "--hide-scrollbars", "--no-first-run", "--no-default-browser-check",
        "--autoplay-policy=no-user-gesture-required", "--auto-accept-this-tab-capture",
        "about:blank"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        async with aiohttp.ClientSession() as http:
            for _ in range(50):
                try:
                    pages = await (await http.get(f"http://127.0.0.1:{PORT}/json/list")).json()
                    page = next(p for p in pages if p["type"] == "page"); break
                except Exception:
                    await asyncio.sleep(0.2)
            async with http.ws_connect(page["webSocketDebuggerUrl"], max_msg_size=0) as ws:
                cdp = CDP(ws); reader = asyncio.create_task(cdp.reader())
                await cdp.call("Page.enable")
                await cdp.call("Page.navigate", url=PAGE)
                await asyncio.sleep(2)
                # 탭 녹화는 실제 창 크기로 찍혀요: 화면 안쪽이 정확히 1920×1080이 되게 창 크기를 맞춰요
                win = (await cdp.call("Browser.getWindowForTarget"))["windowId"]

                async def fit_window():
                    for _ in range(5):
                        iw, ih = await cdp.js("[innerWidth, innerHeight]")
                        if (iw, ih) == (W, H):
                            return True
                        b = (await cdp.call("Browser.getWindowBounds", windowId=win))["bounds"]
                        await cdp.call("Browser.setWindowBounds", windowId=win,
                                       bounds={"width": b["width"] + W - iw, "height": b["height"] + H - ih})
                        await asyncio.sleep(0.8)
                    return False
                await fit_window()
                await cdp.call("Page.reload")
                await asyncio.sleep(3)
                info = await cdp.js("({w: innerWidth, h: innerHeight, n: (window.NARRATION||[]).length, ok: !!window.PLANB})")
                print("페이지:", info, flush=True)
                if (info["w"], info["h"]) != (W, H):
                    raise RuntimeError(f"화면 크기를 {W}×{H}로 맞추지 못했어요: {info}")
                t0 = time.time()
                await cdp.js("window.__recStart = " + RECORD_JS.strip() + "; 0", await_promise=False)
                for _ in range(40):
                    if await cdp.js("!!window.__captured", await_promise=False):
                        break
                    await asyncio.sleep(0.2)
                await asyncio.sleep(1)   # 막대가 다 나타난 뒤에 재요
                print("막대가 뜬 뒤 화면:", await cdp.js("[innerWidth, innerHeight]"), flush=True)
                if not await fit_window():
                    raise RuntimeError(f"녹화 중 화면을 {W}×{H}로 맞추지 못했어요.")
                await cdp.js("window.__fit = true; 0", await_promise=False)
                # 녹화가 끝날 때까지 기다려요
                while True:
                    await asyncio.sleep(2)
                    st = await cdp.js("window.__rec ? {done: __rec.done, mime: __rec.mime} : null", await_promise=False)
                    if st and st["done"]:
                        break
                    if time.time() - t0 > 400:
                        raise RuntimeError("녹화가 400초 안에 끝나지 않았어요.")
                    if not st and time.time() - t0 > 20:
                        e = await cdp.js("window.__recStart.then(()=>null, e => String(e))", timeout=10)
                        raise RuntimeError(f"녹화를 시작하지 못했어요: {e}")
                    print(f"  녹화 중… {int(time.time() - t0)}초", flush=True)
                size = await cdp.js("__rec.blob.size", await_promise=False)
                print("녹화 끝:", st["mime"], size, "바이트", await cdp.js("JSON.stringify({w: __size.width, h: __size.height, s: __size.displaySurface})", await_promise=False), flush=True)
                step, data = 3 * 1024 * 1024, bytearray()
                for off in range(0, size, step):
                    b64 = await cdp.js(
                        f"(async()=>{{const u=new Uint8Array(await __rec.blob.slice({off},{off + step}).arrayBuffer());"
                        f"let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s);}})()",
                        timeout=120)
                    data += base64.b64decode(b64)
                out = OUT if "mp4" in st["mime"] else OUT[:-4] + ".webm"
                with open(out, "wb") as f:
                    f.write(data)
                print("저장:", out, len(data), "바이트", flush=True)
                reader.cancel()
                try:
                    await cdp.call("Browser.close", timeout=5)
                except Exception:
                    pass
    finally:
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()


if __name__ == "__main__":
    asyncio.run(main())
