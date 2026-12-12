# Papers the code is written from

A local copy of each paper is kept in `refs/papers/`. That folder is gitignored: the papers belong to their publishers or authors, and this repo is public. The links below are committed, so anyone can get each paper from its source.

| Paper | Used for | Online | Local |
|---|---|---|---|
| A. Peytavie, T. Dupont, E. Guérin, Y. Cortial, B. Benes, J. Gain, E. Galin. *Procedural Riverscapes*. Computer Graphics Forum 38(7), Pacific Graphics 2019, pp. 35–46. | The water features (calm, turbulent, wave, cascade, whirlpool) and their merge/replace fold: section 6. Design: meta/design/water-lab.md, "The river layer". | [DOI 10.1111/cgf.13814](https://doi.org/10.1111/cgf.13814) (publisher); [author's PDF, Purdue](https://www.cs.purdue.edu/homes/bbenes/papers/Peytavie19CGF.pdf); [Eurographics library](https://diglib.eg.org/handle/10.1111/cgf13814) | `refs/papers/Peytavie19CGF.pdf` |
| J. Tessendorf. *Interactive Water Surfaces* (iWave). Rhythm and Hues Studios, 2004. | The wave field: the vertical-derivative kernel, the explicit step, sources and obstructions (src/phylomorph/water/kernel.ts, glsl.ts FS_STEP). | [author's PDF, Clemson](https://jtessen.people.clemson.edu/reports/papers_files/Interactive_Water_Surfaces.pdf); [his other reports](https://jtessen.people.clemson.edu/reports/index.html) | `refs/papers/Tessendorf04-Interactive_Water_Surfaces.pdf` |

Notes from reading them:
- Peytavie et al. print (1−α_A) in the replace operator (section 6.2); (1−α_B) is meant.
- Tessendorf recommends a kernel of radius P = 6 (13×13), built as a Bessel sum with σ = 1 and Δq = 0.001 over 10 000 terms. Our `iwaveKernel` keeps P = 6 but departs from it: it is an inverse DFT with σ = 0.6, its mean is taken out, and a small Laplacian is added so the checkerboard mode cannot grow. The two-Gaussian separable form that replaces it in kernel.ts is our own, fitted to that table.
