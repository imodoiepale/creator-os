#!/usr/bin/env python3
"""Bake a story edit's picture and music bed from story.json, once per edit.
Picture: each shot is cut (with optional slow motion and stabilising), cleaned of phone compression,
upscaled to 1080x1920, graded with a .cube look, then given halation, vignette and film grain.
Music: the chosen section is levelled in three stages and ducked under the voice.
Usage (from the workspace root): python3 -I Pipeline/bake_plate.py <story.json> [picture|music|all]"""
import json
import os
import subprocess
import sys
import tempfile

story = json.load(open(sys.argv[1]))
what = sys.argv[2] if len(sys.argv) > 2 else "all"
FF = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y"]


def picture():
    lut = f"Assets/luts/{story['look']}.cube"
    clean = "deblock=filter=strong:block=8:alpha=0.12:beta=0.06:gamma=0.06:delta=0.06,hqdn3d=2.2:9:4:10,format=yuv444p"
    look = (f"scale=1080:1920:flags=lanczos,gblur=sigma=5:planes=6,unsharp=5:5:0.4:5:5:0,lut3d={lut},split[a][b];"
            "[b]curves=all='0/0 0.62/0 1/0.85',gblur=sigma=26,colorchannelmixer=rr=1:gg=.72:bb=.58[h];"
            "[a][h]blend=all_mode=screen:all_opacity=.36,vignette=angle=PI/4.2,noise=alls=9:allf=t,format=yuv420p")
    with tempfile.TemporaryDirectory() as tmp:
        parts = []
        for i, sh in enumerate(story["shots"]):
            sp = sh.get("speed", 1)
            pre = []
            if sh.get("stab"):
                pre.append("deshake=rx=32:ry=32:edge=mirror")
            if sp != 1:
                pre.append(f"setpts=PTS/{sp},minterpolate=fps=30:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1")
            pre.append("fps=30")
            vf = ",".join([*pre, clean, look])
            out = os.path.join(tmp, f"s{i:02d}.mp4")
            subprocess.run([*FF, "-ss", str(sh["src"]), "-t", f"{sh['d'] * sp + 0.2:.3f}", "-i", story["source"], "-t", str(sh["d"]), "-an", "-filter_complex", vf, "-c:v", "libx264", "-preset", "veryfast", "-crf", "15", "-g", "30", "-keyint_min", "30", out], check=True)
            parts.append(out)
        lst = os.path.join(tmp, "list.txt")
        with open(lst, "w") as f:
            f.writelines(f"file '{p}'\n" for p in parts)
        subprocess.run([*FF, "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", "-movflags", "+faststart", story["plate"]], check=True)
    print("picture baked:", story["plate"])


def music():
    m = story["music"]
    dur = sum(s["d"] for s in story["shots"]) + 2.6
    d, e = m["drop_at"], m["speech_end"]
    a, b, c = (10 ** (m[k] / 20) for k in ("before_drop_db", "after_drop_db", "tail_db"))
    vol = f"if(lt(t,{d}),{a:.3f},if(lt(t,{e}),{b:.3f},{b:.3f}+({c:.3f}-{b:.3f})*min(1,(t-{e})/0.6)))"
    graph = (f"[0:a]aresample=48000,aformat=channel_layouts=stereo,volume='{vol}':eval=frame[m];"
             f"[1:a]atrim=duration={e},aresample=48000,aformat=channel_layouts=stereo,apad=whole_dur={dur}[v];"
             f"[m][v]sidechaincompress=threshold=0.04:ratio=4:attack=25:release=380:level_sc=1[d];"
             f"[d]afade=t=in:st=0:d=0.25,afade=t=out:st={dur - 1.4:.2f}:d=1.4,atrim=duration={dur}[o]")
    subprocess.run([*FF, "-ss", str(m["start"]), "-t", str(dur + 0.5), "-i", m["file"], "-ss", str(story["segments"][story["order"][0]]["in"]), "-i", story["voice"], "-filter_complex", graph, "-map", "[o]", "-c:a", "pcm_s24le", story["music_bed"]], check=True)
    print("music baked:", story["music_bed"])


if what in ("picture", "all"):
    picture()
if what in ("music", "all"):
    music()
