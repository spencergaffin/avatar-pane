"""Where the other figure of the film is, by the colors of him."""
import cv2,numpy as np,sys
from scipy import ndimage as nd
def man(f):
    """his places in a frame of the film (0..1, BGR)"""
    g=cv2.GaussianBlur(f,(0,0),1.6); b,gr,r=g[...,0],g[...,1],g[...,2]
    red=(r>b+.02)&(r>.045)                       # hair, vest, belt
    mauve=(r>.19)&(r>b*.72)&(gr<r)               # his skin in shade
    lit=(b>.70)&(b>gr*1.22)&(r>.24)              # and in light
    return red|mauve|lit
