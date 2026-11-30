from pathlib import Path
from playwright.sync_api import sync_playwright


def get_session_dir() -> Path:
    return Path.home() / ".codex-repo-pulse" / "browser-profile"


def main() -> None:
    user_data_dir = get_session_dir()
    if not user_data_dir.exists():
        raise SystemExit(
            f"No saved browser profile found at {user_data_dir}. "
            "Run setup_session.py first."
        )

    with sync_playwright() as p:
        context = p.chromium.launch_persistent_context(
            user_data_dir=str(user_data_dir),
            headless=True,
            channel="chrome",
        )
        cookies = context.cookies()
        print(f"Total cookies found: {len(cookies)}")
        google_cookies = [cookie for cookie in cookies if "google" in cookie["domain"]]
        print(f"Google cookies found: {len(google_cookies)}")
        for cookie in google_cookies:
            print(
                f"- {cookie['name']} "
                f"(domain: {cookie['domain']}, "
                f"expires: {cookie.get('expires', 'N/A')})"
            )
        context.close()


if __name__ == "__main__":
    main()
