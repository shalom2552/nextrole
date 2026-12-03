export interface NameMatchExample {
  term: string;
  name: string;
  rank: number | null;
}

export const nameMatchExamples: readonly NameMatchExample[] = [
  { term: "rust", name: "rust", rank: 0 },
  { term: "rust", name: "Rustacean", rank: 1 },
  { term: "rust", name: "Big Rust", rank: 2 },
  { term: "rust", name: "Ops/Rust", rank: 2 },
  { term: "rust", name: "Pre-rusted", rank: 2 },
  { term: "rust", name: "Team (Rust)", rank: 2 },
  { term: "rust", name: "Crusty", rank: 3 },
  { term: "rust", name: "Gone Fishing", rank: null },
  { term: "c++", name: "C++ Guild", rank: 1 },
  { term: "c++", name: "Learn C++", rank: 2 },
  { term: "c++", name: "Abc++", rank: 3 },
  { term: "c++", name: "Cxx Labs", rank: null },
  { term: "(a", name: "Team (Acme)", rank: 2 },
  { term: "(a", name: "Ka(ab", rank: 3 },
  { term: "(a", name: "Alpha", rank: null },
  { term: "a.c", name: "Big a.c", rank: 2 },
  { term: "a.c", name: "Big abc", rank: null },
];
