from pathlib import Path
from playwright.sync_api import sync_playwright


def get_session_dir() -> Path:
    """Keep browser state outside the Git checkout."""
    session_dir = Path.home() / ".codex-repo-pulse" / "browser-profile"
    session_dir.mkdir(parents=True, exist_ok=True)
    return session_dir


def main() -> None:
    user_data_dir = get_session_dir()

    print("=" * 60)
    print("Google Account Session Setup")
    print(f"Session data will be stored outside the repository: {user_data_dir}")
    print("=" * 60)

    with sync_playwright() as p:
        print("Launching browser. Please wait...")
        context = p.chromium.launch_persistent_context(
            user_data_dir=str(user_data_dir),
            headless=False,
            channel="chrome",
            viewport=None,
            args=["--no-sandbox", "--disable-blink-features=AutomationControlled"],
        )

        page = context.new_page() if not context.pages else context.pages[0]
        print("\nNavigating to Google Colab...")
        page.goto("https://colab.research.google.com/")

        print("\n" + "*" * 50)
        print("ACTION REQUIRED:")
        print("1. Log in to your Google Account in the browser window.")
        print("2. Verify access to Google Colab / AI Studio.")
        print("3. Return to this terminal and press Enter to close the session.")
        print("*" * 50 + "\n")

        input("Press Enter after login is complete...")
        context.close()
        print("Setup complete. Browser state remains outside the repository.")


if __name__ == "__main__":
    main()
