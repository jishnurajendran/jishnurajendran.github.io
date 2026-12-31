"""Precompute real fluxonium qubit eigenvalues, eigenstates, and transitions.

Solves the 1D phase-basis Hamiltonian using finite differences + SciPy's
symmetric tridiagonal eigensolver:

    H = -4 * E_C * d^2/dphi^2 + 0.5 * E_L * (phi - phi_ext)^2 - E_J * cos(phi)

Outputs JSON to src/data/fluxonium_spectrum.json for the interactive
cryostat/chip HUD and spectrum diagram.
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import numpy as np
from scipy.linalg import eigh_tridiagonal


def solve_fluxonium(
    e_j: float = 4.0,
    e_c: float = 1.0,
    e_l: float = 1.0,
    phi_ext_over_2pi: float = 0.5,
    n_grid: int = 801,
    phi_max: float = 3.2 * math.pi,
    n_states: int = 4,
    out_points: int = 161,
) -> dict:
    phi = np.linspace(-phi_max, phi_max, n_grid)
    dphi = phi[1] - phi[0]
    phi_ext = 2.0 * math.pi * phi_ext_over_2pi

    # Kinetic term: -4 E_C d^2/dphi^2 (3-point central finite difference)
    t = 4.0 * e_c / (dphi**2)
    potential = 0.5 * e_l * (phi - phi_ext) ** 2 - e_j * np.cos(phi)

    diag = 2.0 * t + potential
    off_diag = np.full(n_grid - 1, -t)

    evals, evecs = eigh_tridiagonal(
        diag,
        off_diag,
        select="i",
        select_range=(0, n_states - 1),
    )

    # Normalize wavefunctions such that integral |psi(phi)|^2 dphi = 1
    evecs = evecs / math.sqrt(dphi)

    # Fix deterministic sign convention (largest-magnitude lobe positive)
    for k in range(n_states):
        idx = int(np.argmax(np.abs(evecs[:, k])))
        if evecs[idx, k] < 0:
            evecs[:, k] *= -1.0

    # Matrix elements |<0|phi|1>| and |<1|phi|2>|
    phi_01 = float(abs(np.sum(evecs[:, 0] * phi * evecs[:, 1]) * dphi))
    phi_12 = float(abs(np.sum(evecs[:, 1] * phi * evecs[:, 2]) * dphi))
    phi_02 = float(abs(np.sum(evecs[:, 0] * phi * evecs[:, 2]) * dphi))

    # Shift zero energy to ground state for display
    v_min = float(np.min(potential))
    energies_rel = [round(float(e - evals[0]), 4) for e in evals]
    pot_rel = potential - evals[0]

    # Crop display window to [-2.2*pi, 2.2*pi] (where low-lying states live)
    # while keeping exact eigenvalues solved on the wider grid.
    display_mask = np.abs(phi) <= 2.2 * math.pi
    phi_disp = phi[display_mask]
    pot_disp = pot_rel[display_mask]
    vecs_disp = evecs[display_mask, :]

    stride_idx = np.linspace(0, len(phi_disp) - 1, out_points).round().astype(int)
    phi_out = [round(float(phi_disp[i]), 4) for i in stride_idx]
    pot_out = [round(float(pot_disp[i]), 4) for i in stride_idx]
    psi_out = [
        [round(float(vecs_disp[i, k]), 4) for i in stride_idx]
        for k in range(n_states)
    ]

    return {
        "params": {
            "EJ_GHz": e_j,
            "EC_GHz": e_c,
            "EL_GHz": e_l,
            "phi_ext_over_2pi": phi_ext_over_2pi,
        },
        "v_min_offset_GHz": round(float(evals[0] - v_min), 4),
        "energies_GHz": energies_rel,
        "transitions_GHz": {
            "f01": round(float(evals[1] - evals[0]), 4),
            "f12": round(float(evals[2] - evals[1]), 4),
            "f02": round(float(evals[2] - evals[0]), 4),
            "anharmonicity": round(float((evals[2] - evals[1]) - (evals[1] - evals[0])), 4),
        },
        "matrix_elements": {
            "phi_01": round(phi_01, 4),
            "phi_12": round(phi_12, 4),
            "phi_02": round(phi_02, 4),
        },
        "phi_rad": phi_out,
        "potential_GHz": pot_out,
        "wavefunctions": psi_out,
    }


def main() -> None:
    flux_points = [0.0, 0.25, 0.5]
    dataset = {
        "model": "Fluxonium",
        "hamiltonian": "H = 4 E_C n^2 + (E_L / 2)(phi - phi_ext)^2 - E_J cos(phi)",
        "units": "GHz (h = 1)",
        "solver": "scipy.linalg.eigh_tridiagonal (N=801, phi in [-3.2pi, 3.2pi])",
        "sweeps": [solve_fluxonium(phi_ext_over_2pi=fx) for fx in flux_points],
    }
    out_path = Path(__file__).resolve().parents[1] / "src" / "data" / "fluxonium_spectrum.json"
    out_path.write_text(json.dumps(dataset, indent=2) + "\n", encoding="utf-8")

    sweet = dataset["sweeps"][-1]
    print(f"Wrote {out_path}")
    print(
        f"Sweet spot (phi_ext = pi): f01 = {sweet['transitions_GHz']['f01']} GHz, "
        f"f12 = {sweet['transitions_GHz']['f12']} GHz, "
        f"alpha = {sweet['transitions_GHz']['anharmonicity']} GHz"
    )


if __name__ == "__main__":
    main()
