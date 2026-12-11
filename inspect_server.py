with open('/root/imopanel/server.js', 'r') as f:
    lines = f.readlines()

for i, line in enumerate(lines[:150]):
    print(f"{i+1}: {line}", end='')
