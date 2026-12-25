"""Exercise a project deployment with the actual reviewed edition in Chromium."""
import os
import shutil
import tempfile
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check_ticket_clock(page, url):
    expect(page.locator('#dialBars line')).to_have_count(24)
    expect(page.locator('#dialCount')).to_have_text('157,398')
    expect(page.locator('#totalB')).to_have_text('17,209')
    expect(page.locator('#verdict')).to_contain_text('9.1×')
    expect(page.locator('#clockAll tr')).to_have_count(24)
    expect(page.locator('#clockSource')).to_contain_text('422')
    expect(page.locator('#clockFilter')).to_contain_text('1200–1259')
    expect(page.locator('#clockRows tr')).to_have_count(5)
    page.locator('#dialBars text').first.click()
    expect(page.locator('#hourA')).to_have_value('0')
    page.locator('#scrubber').press('ArrowRight')
    expect(page.locator('#hourA')).to_have_value('1')
    page.click('#play')
    expect(page.locator('#hourA')).to_have_value('2')
    page.click('#play')
    page.select_option('#clockYear','2008')
    expect(page.locator('#clockSource')).to_contain_text('2008 ZIP')
    page.select_option('#clockYear','2025')
    page.click('#rush')
    expect(page.locator('#leadersNow')).to_contain_text('Stopping during rush hour led at 4 pm')
    expect(page.locator('#clockRows tr').first).to_contain_text('20,631')
    page.click('#swap')
    expect(page.locator('#clockRows tr').first).to_contain_text('27,457')
    page.click('#moreRanks')
    assert page.locator('#clockRows tr').count() > 5
    with page.expect_download() as file:
        page.click('#rankCsv')
    assert '"2025","403","STOP-SIGNED HIGHWAY-RUSH HOUR","27457","15551"' in file.value.path().read_text()
    page.locator('#clockRows button').first.click()
    expect(page.locator('#chosen')).to_contain_text('403')
    expect(page.locator('#breakdown tr')).to_have_count(25)
    expect(page.locator('#breakdown tr').nth(16)).to_contain_text('27,457')
    page.click('#copyHours')
    expect(page.locator('#clockCopied')).to_contain_text('link')
    page.goto(page.locator('#quickLink').get_attribute('href'))
    expect(page.locator('#hourA')).to_have_value('16')
    expect(page.locator('#hourB')).to_have_value('15')
    page.click('#extremes')
    page.set_viewport_size({'width': 320, 'height': 700})
    page.goto(page.locator('#quizLink').get_attribute('href'))
    expect(page.locator('#clockGame')).to_be_visible()
    expect(page.locator('#guessA')).to_have_text('12 pm – 1 pm')
    expect(page.locator('#quizResult')).to_be_empty()
    page.click('#guessA')
    expect(page.locator('#quizScore')).to_contain_text('1 of 1 correct')
    expect(page.locator('#quizResult')).to_contain_text('1200–1259 and 2300–2359')
    for _ in range(4):
        page.click('#nextRound')
        page.click('#guessB')
    expect(page.locator('#quizScore')).to_contain_text('Final score')
    page.click('#nextRound')
    expect(page.locator('#quizScore')).to_contain_text('0 correct')
    page.click('#guessA')
    page.click('#seeRound')
    expect(page.locator('#clockGame')).to_be_hidden()
    page.click('#fastQuiz')
    page.keyboard.press('Escape')
    expect(page.locator('#clockGame')).to_be_hidden()
    for width in (320, 390, 720, 735, 820, 1280):
        page.set_viewport_size({'width': width, 'height': 844})
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), width
    page.goto(url + '?code=207&from=2023&to=2024&fine=50#details')
    expect(page.locator('#breakdown')).to_contain_text('23,579')
    page.goto(url + '?clock=2025&hour=12&vs=23&quiz=1')
    page.click('#guessB')
    expect(page.locator('#quizScore')).to_contain_text('0 of 1 correct')
    page.click('#seeRound')
    expect(page.locator('#totalA')).to_have_text('157,398')


def main():
    screenshots = ROOT / "browser-checks"
    screenshots.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as temp:
        shutil.copytree(ROOT / "dist", Path(temp) / "parkingledger")
        server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=temp))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        url = f"http://127.0.0.1:{server.server_port}/parkingledger/"
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(executable_path=os.environ.get("CHROME_BIN"))
                page = browser.new_page(viewport={"width": 1280, "height": 980})
                errors = []
                page.on("pageerror", lambda err: errors.append(str(err)))
                page.route("**/assets/*", lambda r: r.abort())
                page.goto(url)
                expect(page.locator('#vancouver-compare')).to_contain_text('17,625')
                page.locator('#vancouver-signs button').nth(1).click()
                expect(page.locator('#vancouver-compare')).to_contain_text('5,961')
                page.fill('#vancouver-search','st')
                page.locator('#vancouver-results button').last.click()
                assert page.locator('#vancouver-results button').count()>36
                page.fill('#vancouver-search','800 richards')
                page.locator('#vancouver-results button').first.click()
                expect(page.locator('#vancouver-compare')).to_contain_text('17,625')
                page.select_option('#vancouver-base','2025')
                page.select_option('#vancouver-year','2026')
                expect(page.locator('#vancouver-compare')).to_contain_text('13,293')
                expect(page.locator('#vancouver-months button')).to_have_count(9)
                page.click('#vancouver-months button:nth-child(3)')
                expect(page.locator('#vancouver-count')).to_contain_text('1,548')
                expect(page.locator('#vancouver-offences')).to_contain_text('17.1(B)')
                page.evaluate("window.scrollTo(0, 0)")
                expect(page.locator("#app")).to_be_visible()
                expect(page.locator("#facts")).to_contain_text("2,051,175")
                page.screenshot(path=str(screenshots / "desktop.png"), full_page=True)
                page.locator("#chart button").last.click()
                expect(page.locator("#peak")).to_contain_text("2025")
                page.locator("#policy").click()
                expect(page.locator("#breakdown")).to_contain_text("220,662")
                page.locator("#breakdown button", has_text="$50").click()
                expect(page.locator("#amount")).to_have_value("50")
                expect(page.locator("#breakdown")).to_contain_text("23,579")
                page.locator("[data-unit=fine]").click()
                page.locator("#to").select_option("2025")
                page.locator("#quick button").nth(1).click()
                expect(page.locator("#facts")).to_contain_text("270,929")
                with page.expect_download() as file:
                    page.locator("#download").click()
                assert '"2025"' in file.value.path().read_text()
                page.locator("#to").select_option("2024")
                page.locator("[data-unit=fine]").click()
                expect(page.locator("#breakdown")).to_contain_text("108,634")
                page.locator("#from").select_option("2009")
                expect(page.locator("#change")).to_contain_text("No like-for-like comparison")
                page.locator("#finder summary").click()
                page.locator("#search").fill("<img>")
                expect(page.locator("#matches")).to_contain_text("No matches")
                page.locator("#search").fill("hydrant")
                page.locator("#suggestions button").first.focus()
                page.keyboard.press("Enter")
                expect(page.locator("#chosen")).to_contain_text("HYDRANT")
                page.set_viewport_size({"width": 390, "height": 844})
                page.goto(url + "?code=207&from=2023&to=2025")
                expect(page.locator("#facts")).to_contain_text("366,917")
                assert page.locator("#offence").bounding_box()["y"] < 844
                page.screenshot(path=str(screenshots / "mobile.png"), full_page=True)
                page.locator("[data-unit=hour]").click()
                expect(page.locator("#breakdown tr")).to_have_count(25)
                page.locator("#quick button").first.click()
                for width in (390, 320, 768, 821, 1280):
                    page.set_viewport_size({"width": width, "height": 844})
                    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), width
                page.goto(url)
                check_ticket_clock(page, url)
                page.route("**/ledger.json", lambda route: route.fulfill(json={"count":0,"years":[]}))
                page.goto(url)
                expect(page.locator("#notice")).to_contain_text("could not be verified")
                expect(page.locator("#app")).to_be_hidden()
                assert not errors, errors
                browser.close()
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
