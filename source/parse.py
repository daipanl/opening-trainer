import csv,json,re,sys
rows=list(csv.reader(open(sys.argv[1])))
# (header row index of "Move", start row, list of (col, name))
blocks=[
 (3,[(1,"Two Knights Central Fork - 1st line"),(4,"Two Knights Central Fork - 2nd line"),(7,"Two Knights Central Fork - 3rd line"),(10,"Two Knights Central Fork - 4th line"),(13,"Two Knights Central Fork - 5th line"),(16,"Four Knights - Main line"),(19,"Scotch Four Knights - 1st line"),(22,"Scotch Four Knights - 2nd line"),(25,"Scotch Gambit - Main line")]),
 (21,[(1,"Italian Game - Main line"),(4,"Italian Game - Moller Attack 1"),(7,"Italian Game - Moller Attack 2"),(10,"Italian Gambit Sideline - 1st line"),(13,"Italian Gambit Sideline - 2nd line"),(16,"Italian Gambit Sideline - 3rd line"),(19,"Italian Gambit - 1st line"),(22,"Italian Gambit - 2nd line"),(25,"Italian Gambit - 3rd line")]),
]
def clean(m):
  m=m.strip()
  m=re.sub(r'\s*(=\+|-/\+|\+/-|=)\s*$','',m)
  m=re.sub(r'[!?]+','',m).strip()
  m=m.replace(' ','').replace('0-0-0','O-O-O').replace('0-0','O-O')
  if m and m[0]=='F': m='f'+m[1:]
  return m
out=[]
for hdr,cols in blocks:
  assert rows[hdr][0]=='Move',rows[hdr]
  for c,name in cols:
    moves=[]
    r=hdr+1
    while r<len(rows) and rows[r] and rows[r][0].strip().isdigit():
      w,b=clean(rows[r][c]),clean(rows[r][c+1])
      if w: moves.append(w)
      if b: moves.append(b)
      r+=1
    out.append({"name":name,"moves":moves})
print(json.dumps(out))
