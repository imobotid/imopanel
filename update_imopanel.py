import os
import re

server_js_path = '/root/imopanel/server.js'
index_html_path = '/root/imopanel/public/index.html'

with open(server_js_path, 'r', encoding='utf-8') as f:
    server_code = f.read()

# Let's check how servers are loaded / managed in server.js
print("Server.js read successfully. Length:", len(server_code))
