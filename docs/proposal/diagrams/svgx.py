import re,sys
for n in ["architecture","pipeline","ugc","security","deploy"]:
    h=open(n+".html",encoding="utf8").read()
    css="\n".join(re.findall(r"<style[^>]*>(.*?)</style>",h,re.S))
    svg=re.search(r"<svg viewBox.*?</svg>",h,re.S).group(0)
    m=re.search(r'<html[^>]*>',h).group(0)
    svg=svg.replace("<svg ",'<svg xmlns="http://www.w3.org/2000/svg" data-theme="dark" ',1)
    svg=re.sub(r"(<svg[^>]*>)",lambda k:k.group(1)+"<style><![CDATA["+css+" svg{background:#0b0b0c}"+"]]></style>",svg,count=1)
    open(n+".svg","w",encoding="utf8").write(svg)
print(m)
