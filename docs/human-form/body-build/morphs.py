# The 50 combined body morph vectors (sex, age, musculature, weight, height, fat distribution, shoulders, limbs), from MakeHuman's targets.
import numpy as np
from mh import *
V0, F, G = read_obj(); NV = len(V0)
T = lambda rel: target_dense(rel, NV)
def build():
    vecs = {}
    for g in ('female', 'male'):
        for a in ('young', 'old'):
            race = sum(T(f'macrodetails/{r}-{g}-{a}.target') for r in ('african', 'asian', 'caucasian')) / 3
            for m in ('min', 'average', 'max'):
                for w in ('min', 'average', 'max'):
                    u = 'macrodetails/universal-%s-%s-%smuscle-%sweight.target' % (g, a, m, w)
                    vecs[f'n:{g}:{a}:{m}:{w}'] = race + T(u)
            for h in ('min', 'max'):
                vecs[f'h:{g}:{a}:{h}'] = T(f'macrodetails/height/{g}-{a}-averagemuscle-averageweight-{h}height.target')
    vecs['belly'] = T('stomach/stomach-pregnant-incr.target') + T('measure/measure-waist-circ-incr.target')
    vecs['hips'] = T('measure/measure-hips-circ-incr.target') + T('armslegs/l-upperleg-fat-incr.target') + T('armslegs/r-upperleg-fat-incr.target') + T('buttocks/buttocks-volume-incr.target')
    vecs['shoulders+'] = T('measure/measure-shoulder-dist-incr.target'); vecs['shoulders-'] = T('measure/measure-shoulder-dist-decr.target')
    L = ('upperleg-height', 'lowerleg-height', 'upperarm-length', 'lowerarm-length')
    vecs['limbs+'] = sum(T(f'measure/measure-{t}-incr.target') for t in L); vecs['limbs-'] = sum(T(f'measure/measure-{t}-decr.target') for t in L)
    return vecs
# The baby and child macro shapes, per sex, averaged over the three ancestries as the young and old are. They are kept apart from the 50
# (the explorer's body basis is unchanged), and ride through the same steps (proportions, faceless form, quiet form) as extra vectors;
# the page adds them by MakeHuman's own age blend (data/modifiers/modeling_modifiers.json: years 1, 11, 25, 90 for baby, child, young, old).
AGES = ('baby', 'child')
def age_vectors():
    return {f'age:{g}:{a}': sum(T(f'macrodetails/{r}-{g}-{a}.target') for r in ('african', 'asian', 'caucasian')) / 3 for g in ('female', 'male') for a in AGES}
