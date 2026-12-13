# HingeLab

**[Launch HingeLab](https://edemaine.github.io/hingelab/)** to design reversible
hinged dissections and explore their motions, unfoldings, and tilings.

To work offline, download the repository and open [index.html](index.html)
in a modern browser. No installation or server is needed. Run the tests
with `node --test test.js` from the repository root using a recent Node version.

Start with Henry E. Dudeney’s square and equilateral triangle.
Turn on **View → Hinge parallelogram**,
then try **Hinging** with openings 1 and 3. To try inverse design, select Fish sketch
for A, leave Triangle for B, and choose two bends. Compare the dashed targets
with the result before and after selecting **Require clear motion**. Try
**Unfolding** to see how both nets open from the same surface, and
**Tiling** on both nets. The pencil opens a polygon editor with coordinate
input. **Optimize shapes** keeps the current design if it satisfies the settings
and the search finds no better fit.

### Choose a surface

**Automatic · hinged** searches the first five families. **All tile-makers**
also considers the last three, unless **Require clear motion** is checked.
You can select a specific surface to compare fits. The group column gives
the group used to generate the tiling. A particular design can have extra
symmetries.

| Surface | Group | Result | Example |
| --- | --- | --- | --- |
| Tetramonohedron | p2 | 4 hinged pieces | Square ↔ Triangle |
| Rectangle envelope | p2 | 4 hinged pieces | Lobster ↔ Fish |
| Doubled equilateral triangle | p3 | 3 hinged pieces | Honeycomb ↔ Spinner |
| Doubled 45°–45°–90° triangle | p4 | 3 hinged pieces | Kite net ↔ Crown |
| Doubled 30°–60°–90° triangle | p6 | 3 hinged pieces | Sail ↔ Fin |
| Flat torus | p1 | Translated regions | Steps ↔ Ribbon |
| Flat Klein bottle | pg | Regions with possible flips | Wave ↔ Hook |
| Projective plane with two π-cone points | pgg | Regions with possible flips | Spool ↔ Bow |

The six new pairs starting with Honeycomb ↔ Spinner are original
[HingeLab examples](examples.js). Try **Spool ↔ Bow → Overlay**, then
**Try double cover** and open hinge 3. The larger shapes each contain
one original tile and one reflected copy.

**Custom triangle** accepts two angles in degrees, with all three angles
at least 1°. The solver holds those angles fixed. This mode is separate
from the tile-maker search and has no tiling guarantee.

### Save and load

**Save** downloads an editable HingeLab JSON file. **Load** opens it locally
without running the optimizer. The file stores the model, manual edits,
target polygons, surface selection, bend limit, fit priority, clear-motion
setting and any custom triangle angles. For example, a Klein bottle found
with **All tile-makers** reopens with that search scope still selected.
Choose **Optimize shapes** to search again from the restored design.

The active tab, selected hinge, tiling side and animation position are saved.
Playback resumes paused. A saved double cover includes the original projective
plane design. Loading clears undo history and fits the view to your screen.

**Load** also accepts **Coordinates (JSON)** exports. Older exports preserve
the geometry and targets but lack search settings. HingeLab uses the model
family when available, automatic bends, equal priority and no motion filter.

### Export

**Export SVG** saves the current view. Click the surface name for a JSON
download with raw coordinates, both cut graphs, piece polygons in chain
order, the basis, the input and the fit. In JSON, indices start at zero.
The nets are in physical coordinates before the independent display
rotations. Each piece starts at its own hinge. The two vertex lists for a
piece have opposite traversal order. The dimensions are in units in which
each net has area 2. For tile pairs, the JSON includes the domain paths,
periods and candidate overlay maps from B to A. Each map is given by its
origin and two matrix columns. Some bounding boxes meet without an actual
intersection.

## Manual editing

In **Dissection**, choose **Edit dissection**. Hover over a point to highlight
its copies. Drag a purple junction or a small white bend in either drawing.
For example, move the junction inside the square and watch the corresponding
corners of the triangle move. Drag one of those corners to edit the same cut
from the other side. Click or drag an edge to add a bend. Select a bend
and use **Remove bend** or Delete to straighten the path through it.

In four-piece designs the white rings control the shared hinge parallelogram. Dragging one changes
both silhouettes while preserving their areas and keeping the centers of the
parallelograms fixed. Hold Shift to lock the shear, for example to keep the
lobster and fish on a rectangle envelope. Triangle designs let you drag
the Y junctions and bends with the three hinges fixed. Drag away from
edges to pan.

For the torus, Klein bottle and projective plane, choose **Edit tiles**
in **Tiles**, **Overlay** or **Tiling**. Hover over an edge to find its
mate. Drag a white bend on either copy. Click or drag an edge to add a
pair of bends. Removing one removes its mate. The other tile keeps its
own boundary paths.

Drag a purple corner to change the shared width and height while keeping
both areas fixed. The torus also shares the shear. On the Klein bottle
and projective plane, each tile has its own horizontal offset. Hold Shift
to keep the shear or offset fixed. In **Tiling**, edit the highlighted
copy and switch between A and B to choose a tile. All copies update as
you drag. The rings on the projective plane mark fixed half-turn centers.

During editing, the original targets stay in place. Errors use the best
alignment found for the current outlines. **Done** applies that alignment
to the view. **Use both as targets** copies the current pair into the two
target slots without running a search. Undo and redo (Ctrl/Cmd+Z and
Ctrl/Cmd+Shift+Z) remain available in the editor until a new search or
example. Escape cancels the current drag.

Every displayed edit must pass the embedding and area checks in both nets.
For hinged designs the motion check runs on release. Search settings such as **Require
clear motion** apply to optimization. Leave **Bends per edge** on **Auto**
to refine a hand-edited design with unequal bend counts or a bent spine.

## Examples from the literature

Choose **Examples** beside **Target shapes** to load a complete dissection.
Each animal is also available separately in the target menus.

| Pair | Surface | Source |
| --- | --- | --- |
| Square ↔ Triangle | Tetramonohedron | Henry E. Dudeney, “Puzzles and prizes,” *Weekly Dispatch* (1902). [Diagram in Akiyama, Demaine & Langerman, Fig. 1](https://arxiv.org/pdf/1803.01172#page=1) |
| Lobster ↔ Fish | Rectangle envelope | [Akiyama, Demaine & Langerman, Fig. 6b](https://arxiv.org/pdf/1803.01172#page=7) |
| Seahorse ↔ Weasel | Tetramonohedron | [Akiyama, Langerman & Matsunaga, Fig. 11](https://arxiv.org/pdf/1607.00538#page=9) |
| Donkey ↔ Fox | Tetramonohedron | [Akiyama, Langerman & Matsunaga, Fig. 13](https://arxiv.org/pdf/1607.00538#page=11) |

[examples.js](examples.js) approximates each interior cut tree by polylines.
The two drawings share a hinge parallelogram after small adjustments to the
traced coordinates. Each tree generates the other animal's entire outline.
The reconstructions preserve rigid pieces and tile in both configurations.
All four equal-rate motions show overlap for each animal pair. The geometric
presets and the separate **Fish sketch** are drawn directly in [studio.js](studio.js).

To try recovering a dissection from its outlines, load **Seahorse ↔ Weasel**,
set **Bends per edge** to **Straight**, then return to **Auto**. The straight
cuts give an approximation. **Auto** recovers the detailed cuts from the
target coordinates. Leave **Require clear motion** off for this experiment.

## The inverse problem

Given one or two simple target polygons, which nearby polygons are
noncrossing nets of the same convex tile-maker?

In [*Reversible Nets of Polyhedra*](https://arxiv.org/abs/1607.00538),
Jin Akiyama, Stefan Langerman and Kiyoko Matsunaga describe **parcel magic**.
Unfold one polyhedron along two noncrossing cut trees. The cuts inside
each net become the other net’s outline. For a doubly covered polygon,
the authors credit J. Akiyama and T. Tsukamoto with
[**envelope magic**](https://arxiv.org/pdf/1607.00538#page=7).
The lobster and fish use a doubly covered rectangle.

Jin Akiyama, Erik D. Demaine and Stefan Langerman proved the converse in
[*Polyhedral Characterization of Reversible Hinged Dissections*](https://arxiv.org/abs/1803.01172).
Every reversible hinged dissection arises from two noncrossing nets of
a common polyhedron. HingeLab uses the convex case.

To turn this construction into a design problem, the optimizer
chooses the intrinsic surface metric, two embedded spanning cut trees,
and the two planar developments. Require each development to be a simple
disk, both trees to be noncrossing on the surface, and their union to give
a chain with the desired hinge incidences. Optimize shape error, optionally
subject to a motion constraint.

HingeLab uses three or four cone points, each a leaf in both trees.
The optimizer works directly in two plane charts. Only the unfolding view
needs the 3D realization.

### Four hinges on a parallelogram

The hinges correspond to the **4-base** in Jin Akiyama and Kiyoko Matsunaga’s
[algorithm for folding Conway tiles](https://www.jstage.jst.go.jp/article/ipsjjip/28/0/28_750/_article).
These four points form a parallelogram in each net and become the four
vertices of the folded surface.

Write the hinges in chart coordinates as
`h = [(0,0), (1,0), (1,1), (0,1)]`. Let `u = (w,0)`, `v = (s,1/w)`,
with positive w. Use basis (u,v) in A and (u,−v) in B. A and B have opposite
hinge traversal orders. Piece i joins hᵢ and hᵢ₊₁, with indices modulo four.
In physical coordinates its map from A to B is

    Fᵢ(p) = Bᵢ + (−1)ⁱ (p − Aᵢ).

Here Aᵢ and Bᵢ are the physical positions of hᵢ. The formula takes both
endpoints to their counterparts. Adjacent maps differ by a half-turn about
their common hinge. Conversely, if consecutive pieces change orientation by
π, writing the two closure equations for the four hinge vectors gives
`e₀ + e₁ + e₂ + e₃ = e₀ − e₁ + e₂ − e₃ = 0`. Thus opposite vectors cancel.
The parallelogram follows from closure.

Draw a tree in each chart with leaves at the hinges. For each i, take the
unique path joining consecutive leaves in B and transport it back by Fᵢ⁻¹.
This is the outer arc of piece i in A. Its other arc is the path in A.
The roles reverse in B. Thus each target's outline depends only on the
metric and **one** tree. The other tree matters through feasibility.
In the code, `trees[0]` makes the rim of A and lies inside B.

The choices for a tree without degree-two vertices are a star or two
trivalent junctions joined by a spine, with either of the two planar
adjacent pairings. Each leaf arm and the spine can bend independently.
**Bends per edge** defaults to **Auto**, which preserves existing and
recovered bends and tries two bends per edge on fresh numerical candidates.
Numeric settings up to 48 cap each arm and spine separately. Lower limits
can exclude the current solution. Higher limits take longer to search.

The solver tests both outline-plus-tree graphs for intersections or
unintended touches and requires every piece to have positive signed area
in chart coordinates (at least 0.025).
Each piece cycle is then simple. The oriented cycles sum to the outline
because tree edges cancel in opposite directions. By winding number the
pieces cover the outline exactly once. This also explains why the
noncrossing requirement cannot be replaced by fitting two tiles with the
same period lattice.

### Why both polygons tile

Jin Akiyama classified [convex tile-makers](https://doi.org/10.1080/00029890.2007.11920450),
polyhedra whose every net tiles the plane. Stefan Langerman and Andrew
Winslow [extended the classification to closed surfaces](https://andrewwinslow.com/papers/tilemakers-jcdcgg15.pdf).
[tiles.js](tiles.js) implements one construction for each of the eight
families. The parametrizations cover a subset of possible developments.

**Four hinges.** For the tetramonohedron and rectangle envelope, the hinge
coordinates give a direct construction of both tilings.

Let L be the integer span of u and v. The group consists of
`p ↦ ±p + 2ℓ` with ℓ in L. The half-turn centers are L. The two copies
of a leaf arm on a net's rim are paired by a half-turn about its hinge.
The two copies of a spine are related by a translation in 2L, since the
corresponding piece indices differ by two. All rim edges therefore cancel
in the oriented sum over the group. Coverage is constant off the edges.

To see the multiplicity, the two consecutive-leaf paths containing each
internal edge traverse it in opposite directions. In the formula for the
oriented area of the transported paths, the rotation-only terms cancel
in pairs. The translation terms depend only on the path endpoints, so the
area is independent of tree geometry. For a centered star the outline is
a parallelogram of area 2 |det(u,v)| = 2. There are two tiles per translation
cell of area 4. Thus the coverage is one. The quotient identifies exactly
the rim pairs and has four cone points indexed by L/2L. The maps Fᵢ are
group elements, so both nets represent the same quotient surface.

Gauss-reduce L, taking a short basis a,b with
`0 ≤ a·b ≤ |a|²/2 ≤ |b|²/2`. In the perpendicular case the quotient is
a doubly covered rectangle. Otherwise the triangle with vertices 0,a,b
is acute. Triangulate each lattice parallelogram by the shorter diagonal.
In the quotient there are four congruent triangles with the six edges of
a tetrahedron. This gives the tetramonohedron. The rectangle test uses a
numerical tolerance of 1e−10 on the reduced dot product. The envelope-only
numerical search starts with s = 0 and keeps it fixed. Recognition and
refinement can also use other marked bases of a rectangular lattice.

### Three hinges on a doubled triangle

Use a triangle of area 1, with one Y-shaped cut tree on each sheet. Both
trees have the corners as leaves. Each arm can bend independently inside
its sheet. This is a restricted form of the doubled triangle construction
illustrated in [Akiyama, Demaine and Langerman, Fig. 6a](https://arxiv.org/pdf/1803.01172#page=7).

For each side, reflect the path between its endpoints in that side.
This gives a flap of the opposite sheet. The three reflected paths form
one rim. Exchange the two trees to get the other rim and reverse the
second chart's orientation. The two reflections compose to a rotation
on each piece. The 3D view rotates each flap about its base. The hinges
match at closure even when the two sheets occupy the same plane.

At a corner of angle α the cone angle is 2α, so the hinge turns through
2π − 2α. The copies of the corresponding arm on the rim match by rotation
through 2α. For p3, p4 and p6 the orders of these rotations are (3,3,3),
(2,4,4) and (2,6,3). Equivalently, reflect the triangle in its sides to
tessellate the plane, and take the orientation-preserving subgroup. Each
copy of a net retains one triangle and takes its three flaps from neighboring
triangles. Each neighboring triangle contributes its entire Y partition
exactly once.

### Tile pairs on other closed surfaces

**Tiles** shows the edge identifications of two fundamental polygons.
The optimizer varies their boundary paths independently with the same
surface metric. Put wh = 2. Start with a parallelogram of width w and
height h. Replace each independent side or half-side by a polygonal path
and generate its mate by the indicated isometry. Require a simple outline.

* **Torus.** Translate by (w,0) and (sw,h). Both polygons share w and s.
* **Klein bottle.** Use the horizontal translation and the glide
  G(x,y) = (w−x,y+h). Each polygon can choose its own bottom left corner
  (−sw/2,0). The top left corner is (sw/2,h).
* **Projective plane.** Keep G. Pair each lateral half-path by a half-turn
  about (0,h/2) or (w,h/2). The two centers become the two π-cone points.

The periods are the two torus vectors, (w,0) and (0,2h) for pg, and
(2w,0) and (0,2h) for pgg. Each cell has respectively 1, 2 or 4 copies.
The paired boundaries cancel and the total area equals the cell area.

**Overlay** uses each group element f to match A ∩ f(B) with f⁻¹(A) ∩ B.
These regions partition both tiles up to boundaries. Stripes indicate a
change of orientation. Hover to highlight the correspondence, which may
include several disconnected regions. No chain is assumed.

### From the projective plane to a hinged envelope

The reversible dissection theorem assumes a sphere. A cut graph opening
a nonspherical closed surface to a disk must carry essential loops. If
two such graphs met only at noncrossing contacts, one could perturb them
apart. Then the second would lie in the first graph's disk complement,
where all loops contract. This obstructs the direct two-tree construction.

For pgg, the orientation-preserving subgroup is generated by the two
periods and a half-turn. Its quotient is a doubly covered w × h rectangle.
**Try double cover** joins each tile T to G(T) along their shared seam.
The resulting polygons have area 4 before normalization. The app checks
simplicity, recognizes the two p2 rims, tries their cyclic registrations,
and requires an exact fit within numerical tolerance and two noncrossing
trees. Spool ↔ Bow uses a square period cell so the hinge frames can differ
by a quarter turn. Hinging applies to the doubled shapes. A failed test
does not rule out other seams or registrations.

### Unfolding in 3D

The **Unfolding** tab animates two copies of the same surface in sync.
Scrub from Folded to Flat, reverse playback, or drag to rotate both copies.
When folded, solid white lines trace visible cuts and gray dots trace
hidden cuts. Each cut graph becomes a net boundary. Dashed lines mark folds
inside the colored pieces. Use **View** to hide either overlay.
**Fit to view** resets the camera.

For the four-hinge surfaces, take a positively oriented reduced basis a,b and set
`4Z² = a·b`, `4X² = |a|² − a·b`, and `4Y² = |b|² − a·b`.
The lattice point ia + jb maps to
`((−1)^i X, (−1)^j Y, −(−1)^(i+j) Z)`. The four parity classes give
the same four vertices in both nets. At Z = 0 the two layers coincide.

In reduced lattice coordinates the crease lines are at integer x, y and
x+y, omitting x+y for an envelope. No lattice vertex is inside a net.
The crease segments inside it are therefore noncrossing chords. They
separate the disk into rigid panels joined in a tree. The implementation
also subdivides at the colored piece boundaries, keeping coplanar neighbors
together. Starting at one panel, propagate rigid rotations along the shared
edges, scaling each exterior dihedral angle to zero. The two root frames
rotate to match the orientations in the dissection view.

#### Folding the torus, Klein bottle and projective plane

Try **Wave ↔ Hook**. Both copies of the Klein bottle open from the same
square tube. The colors track strips of paper. The folded surface has
overlapping layers, so distinct points can coincide in space. The edge
pairings in **Tiles** specify which points are actually glued.

To fold a tile with rectangular periods, fold x back and forth between
0 and w/2. This identifies x with both x+w and w−x. For the torus and
Klein bottle, wrap y around a square of perimeter h. For the projective
plane, follow two sides of that square and retrace them. This identifies
y with h−y as well, closing both half-turn pairings.

A sheared torus needs one preliminary pleat. Choose a reduced basis a,b
with a·b positive and let n be the unit normal to a−b with
d = n·a = n·b > 0. Fold back the last fraction (1−r)/2 of each interval of
length d along n, where `r² = 1 − (a·b)/d²`. This replaces the common
normal component d of the two periods by rd, making them perpendicular.
The reduced basis guarantees a real r since
`d² − a·b = (|a|² − a·b)(|b|² − a·b)/|a−b|²`.

Unfolding reverses these stages. During each stage the cross section is a
polygonal chain whose segments rotate to horizontal while keeping their
lengths. The other direction stays fixed. Each net remains connected and
its panels stay rigid throughout.

This animation can self-intersect in 3D. **Require clear motion** checks
only the separate planar hinged motion.

### A shortcut for quadrilaterals

For two straight stars, a hub (x,y) in the opposite chart produces the
following four corners in order, with a hinge at each side midpoint.

    (x,−y), (2−x,y), (x,2−y), (−x,y)

The diagonal vectors are 2v and 2u up to signs and order. In particular,
**for this straight-star family** two strictly convex quadrilaterals work
together exactly when their pairs of half-diagonal vectors match after
normalizing area, rotating, choosing the initial side, and reversing the
hinge order for B. The two division ratios along the diagonals can vary
independently in each quadrilateral. Indeed the ratios recover each hub
in the open unit square. Both quadrilaterals contain the hinge square,
so each star is embedded inside the other outline. This gives a direct
test and starting points for more general shapes. The app's size and
parameter limits can still exclude extremely thin examples.

## Recovering cuts from outlines

Given just the polygon coordinates, [recognize.js](recognize.js) tries to
invert the construction before starting numerical optimization. For four
hinges it proceeds as follows.

1. Normalize each outline to area 2. Try the midpoint of each straight
   boundary segment and any marked straight-through vertices as possible
   hinges. Look for pairs of diagonals with equal midpoint, alternating
   endpoints in boundary order, and parallelogram area 1.
2. For each cyclic labeling, map the four boundary arcs into the chart of
   the internal tree. Follow the two paths from each hinge as long as they
   coincide. Their common part gives the arm paired by a half-turn. The
   remaining paths must collapse to one hub or trace the same spine in
   opposite directions, corresponding to translated copies on the rim.
3. Match the two marked bases, check both embeddings, and verify every
   corner of each outline under rigid alignment. For one target, try
   simple partner trees first. If necessary, triangulate the outline and
   route the partner through the triangle centers and shared edge midpoints.

This works in either order on all three animal pairs, even with the hinge
markers removed. It can miss a hinge hidden off-center in a straight
segment or fail on rounded coordinates. A failed recognition attempt says
nothing about whether a solution exists.

For a doubled triangle, two marked corners determine the third hinge.
The solver reflects all three rim paths back into one triangle and checks
that the paired arms end at one hub. It tries both handednesses for the
30°–60°–90° triangle. For tile pairs it looks for four boundary corners
spanning a parallelogram of area 2, reconstructs the side pairings, and
checks the complete outline and shared metric.

## Objective and search

[HingeLab’s solver](solver.js) normalizes each target to area 2.
For a candidate N and target T with
boundaries parameterized by normalized arclength in the same orientation,
use the squared error

    E(N,T) = min (1 / 128) Σⱼ ‖R N(j/64 + φ) + t − T(j/64)‖².

Here j runs from 0 to 63. Minimize over rotations R, translations t, and
cyclic phase φ, with no reflection. The factor 1/2 beyond averaging divides
by the common area. For two targets minimize λ E(A,T₁) + (1−λ) E(B,T₂).
For a single target minimize just E(A,T₁), leaving B free. The displayed
percentage is 100 times the square root of the error. It is a distance,
not a percentage of area in disagreement. Short features between samples
can be missed. A displayed zero can also be rounding.

For each integer cyclic shift the planar Procrustes rotation follows from
the summed cross and dot products of centered samples. Starting at the
best shift, the solver takes local phase steps using the boundary tangents
after removing infinitesimal translation and rotation.

The solver first checks the current design and then tries boundary
recognition. A compatible match at every corner ends the search. Otherwise
the solver refines a copy of the current design, including individual
bend coordinates. For four hinges it tries all nine tree pairs, Dudeney seeds
in both orders, and any quadrilateral seeds. Decreasing-step coordinate
search refines the leading candidates with up to eight bends per edge,
then tries higher requested limits on the leader. Numerical search bounds
|log w| by 0.85 and |s| by 2. Neither phase optimization nor the search
over designs is guaranteed globally optimal. For the other families the
search starts from several Y junctions or period lengths, then adds
bends to the two most promising candidates. The torus search bounds |s|
by 2. The nonspherical families bound w between √2 exp(−1.2) and
√2 exp(1.2).

## Motion as a univariate problem

[HingeLab’s motion check](motion.js) tests one schedule for each opening.
For four pieces, open one hinge and index the resulting chain from 0 to 3. Turn all
three joints at the same rate through −π. Up to an overall rigid motion,
piece j rotates by −jθ, with θ from 0 to π. Its position follows by adding
the preceding rotated hinge vectors. This keeps three joints connected
throughout and closes the last one at both endpoints.

**A finite collision test for this path.** Triangulate the four pieces.
In the frame of a directed triangle edge, any vertex on another piece is
a sum of constant vectors rotated through kθ for integers |k| ≤ 3.
Its orientation determinant against the edge is therefore a trigonometric
polynomial of degree at most three. Put
`x = tan(θ/2)/(1+tan(θ/2))`, `D = (1−x)² + x²`. Then

    D³ exp(−ikθ) = (1−x−ix)^(3+k) (1−x+ix)^(3−k).

Since D is positive, we only need signs of degree-at-most-six polynomials
on [0,1]. For a pair of triangles, split the interval at the roots of their
18 directed edge–vertex tests. Test an interior point of each interval by
the separating axis theorem. A positive-area overlap persists on an open
interval, so isolated times need no separate overlap test. Identically
zero tests never give a strictly interior vertex. With exact arithmetic
this takes O(n²) constant-degree sign problems for n total vertices after
triangulation. The implementation brackets roots by recursively finding
derivative roots, then bisects in floating point. It is a numerical screen,
not a certified predicate. Contacts are allowed and there is no allowance
for material thickness or pin radius.

For three pieces, each joint turns through the same fraction of its
total angle. For the three triangle tile-makers use θ from 0 to π/d,
with d = 2 for p4 and d = 3 for p3 and p6. The cumulative rotation rates
are integers of magnitude at most 9. The same substitution with
tan(θ/2) = x tan(π/(2d)) gives polynomials of degree at most 18.
Custom angles can have incommensurable rates. The checker approximates
each exponential by a degree-18 Taylor expansion on each eighth of the
motion, then uses the same numerical root and overlap tests.

**Require clear motion** tries all openings as needed. In addition to
screening finalists, it interpolates their parameters toward simpler seeds
and tests each intermediate design independently. Only one opening has to
pass. A failed check says nothing about asynchronous joint schedules.

## Research directions

These are proposed problems, without a claim of novelty.

1. **What is the cost of motion?** Compare the optimum endpoint error with
   the optimum admitting a synchronous path, then with the optimum over
   independent monotone joint schedules. Can the ratio be unbounded for
   positive endpoint error, or the additive gap bounded away from zero?
   For a fixed opening, half-angle variables give a three-dimensional
   semialgebraic free space. Can monotone reachability there be decided
   efficiently in the number of cut segments?
2. **Can the two fits be decoupled?** At a fixed marked lattice, optimizing
   the two rims independently gives a lower bound on joint error. When
   do two individually optimal trees pass the other rim's containment
   test? For polygons, can one enumerate compatible near-optimal placements
   without forming the Cartesian product? The straight-star quadrilateral
   case above gives a tractable starting point.
3. **Can we certify near-optimality?** With the lattice, registrations and
   sample-to-edge fractions fixed, every sample is affine in hub and bend
   coordinates. Dropping the embedding constraints gives a convex
   least-squares bound for that correspondence. Can one bound whole
   intervals of correspondences tightly enough for branch and bound?
   How does the required number of bends grow with the desired error?
4. **When does the double cover work?** Characterize the pairs of pgg
   domains whose lifts have noncrossing trees. Is there an efficient
   criterion for choosing the seam? Which pairs require a square metric?
   Can one optimize the original pair subject to a clear motion upstairs?
5. **What changes if pieces can flip?** For two disk developments on a
   common nonspherical surface, an overlay matches regions by isometries.
   Can we recognize when these regions admit a single hinged chain?
   How few reflections suffice if we can choose both cut graphs?

## License

HingeLab is available under the [MIT License](LICENSE).
