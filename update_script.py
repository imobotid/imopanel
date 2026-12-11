import re

# Let's inspect index.html for servers list rendering and console view
with open('/root/imopanel/public/index.html', 'r', encoding='utf-8') as f:
    html = f.read()

print("HTML loaded successfully.")
