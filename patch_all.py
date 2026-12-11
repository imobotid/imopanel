import re

with open('/root/imopanel/server.js', 'r') as f:
    server_js = f.read()

print("Original server.js length:", len(server_js))
