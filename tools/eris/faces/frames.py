"""The film's frames that the faces and the ways between them are made of -> fr/<number>.png: python frames.py <clip>"""
import cv2,os,sys
want=lambda n:1010<=n<=1140 or 1246<=n<=1254 or 1362<=n<=1370 or 1532<=n<=1604 or 1650<=n<=1714
os.makedirs('fr',exist_ok=True); c=cv2.VideoCapture(sys.argv[1]); n=0
while n<1715 and c.grab():
    if want(n): cv2.imwrite(f'fr/{n}.png',c.retrieve()[1],[cv2.IMWRITE_PNG_COMPRESSION,1])
    n+=1
