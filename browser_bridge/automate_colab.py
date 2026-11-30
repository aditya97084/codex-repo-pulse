import os
import sys
import time
import argparse
from playwright.sync_api import sync_playwright

def get_session_dir():
    current_dir = os.path.dirname(os.path.abspath(__file__))
    return os.path.join(current_dir, "user_data")

def main():
    parser = argparse.ArgumentParser(description="Automate Google Colab")
    parser.add_argument("--code", type=str, help="Python code to execute in Colab cell")
    parser.add_argument("--debug", action="store_true", help="Dump screenshot and HTML for debugging")
    parser.add_argument("--headful", action="store_true", help="Run browser in headful mode")
    args = parser.parse_args()

    user_data_dir = get_session_dir()
    
    if not os.path.exists(user_data_dir):
        print("Error: Session data not found. Run setup_session.py first.")
        sys.exit(1)

    print("Connecting to persistent session...")
    with sync_playwright() as p:
        # Launch browser
        context = p.chromium.launch_persistent_context(
            user_data_dir=user_data_dir,
            headless=not args.headful,
            channel="chrome",
            viewport={"width": 1280, "height": 800},
            args=["--no-sandbox", "--disable-blink-features=AutomationControlled"]
        )
        
        page = context.new_page() if not context.pages else context.pages[0]
        
        print("Navigating to Google Colab (New Notebook)...")
        # Go to Colab and create a new notebook directly
        page.goto("https://colab.research.google.com/#create=true")
        
        # Wait for page load
        print("Waiting for page load...")
        page.wait_for_timeout(10000)  # Wait 10 seconds for Colab to load
        
        if args.debug:
            print("Debugging: Taking screenshot and saving HTML...")
            page.screenshot(path="colab_debug.png")
            with open("colab_debug.html", "w", encoding="utf-8") as f:
                f.write(page.content())
            print("Screenshot saved to colab_debug.png, HTML saved to colab_debug.html")
            
        if args.code:
            print(f"Attempting to write code: {args.code}")
            # Let's try to focus the editor
            # We can try multiple common selectors for Colab's code cells
            selectors = [
                "div.codecell-input-container",
                "div.monaco-editor",
                ".cell.code",
                "div.main-content",
                ".code-cell"
            ]
            
            focused = False
            for selector in selectors:
                try:
                    if page.locator(selector).count() > 0:
                        print(f"Found element: {selector}. Clicking...")
                        page.locator(selector).first.click()
                        focused = True
                        break
                except Exception as e:
                    print(f"Skipping {selector}: {e}")
            
            if not focused:
                print("Could not locate editor with selectors. Clicking middle of screen...")
                page.mouse.click(640, 400)
            
            # Select all, delete, and type code
            print("Typing code...")
            page.keyboard.press("Control+A")
            page.keyboard.press("Backspace")
            page.keyboard.type(args.code)
            
            # Run code cell
            print("Running code cell...")
            page.keyboard.press("Control+Enter")
            
            # Wait for execution to complete
            # We wait 10 seconds for the output to generate
            print("Waiting for output...")
            page.wait_for_timeout(8000)
            
            # Take a screenshot to show output
            page.screenshot(path="colab_output.png")
            print("Output screenshot saved to colab_output.png")
            
            # Let's try to extract output text
            output_selectors = [
                "div.output-vertical",
                "div.output_subarea",
                ".output-stream",
                "div.output_text",
                ".output"
            ]
            
            output_text = ""
            for selector in output_selectors:
                try:
                    if page.locator(selector).count() > 0:
                        output_text = page.locator(selector).first.inner_text()
                        if output_text.strip():
                            print(f"Found output via {selector}:")
                            print(output_text)
                            break
                except Exception as e:
                    pass
            
            if not output_text:
                print("Could not extract output text directly from DOM.")
        
        context.close()

if __name__ == "__main__":
    main()
