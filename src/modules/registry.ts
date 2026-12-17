/** Lazy-loaded module components, keyed by function code (code-splitting keeps startup fast). */
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

type M = LazyExoticComponent<ComponentType>;
const l = (f: () => Promise<{ default: ComponentType }>): M => lazy(f);

export const MODULES: Record<string, M> = {
  DES: l(() => import('./equities/DES')),
  GP: l(() => import('./equities/GP')),
  FA: l(() => import('./equities/FA')),
  RV: l(() => import('./equities/RV')),
  EE: l(() => import('./equities/EE')),
  HDS: l(() => import('./equities/HDS')),
  NEWS: l(() => import('./equities/NEWS')),
  DCF: l(() => import('./valuation/DCF')),
  MULT: l(() => import('./valuation/MULT')),
  DDM: l(() => import('./valuation/DDM')),
  EQS: l(() => import('./screener/EQS')),
  OMON: l(() => import('./options/OMON')),
  OV: l(() => import('./options/OV')),
  OSA: l(() => import('./options/OSA')),
  IVS: l(() => import('./options/IVS')),
  YCRV: l(() => import('./fixed/YCRV')),
  BOND: l(() => import('./fixed/BOND')),
  SPRD: l(() => import('./fixed/SPRD')),
  CRYPTO: l(() => import('./crypto/CRYPTO')),
  DEPTH: l(() => import('./crypto/DEPTH')),
  FUND: l(() => import('./crypto/FUND')),
  CHAIN: l(() => import('./crypto/CHAIN')),
  ECO: l(() => import('./macro/ECO')),
  ECAL: l(() => import('./macro/ECAL')),
  FXC: l(() => import('./macro/FXC')),
  PORT: l(() => import('./portfolio/PORT')),
  BT: l(() => import('./portfolio/BT')),
  W: l(() => import('./tools/W')),
  FXCV: l(() => import('./tools/FXCV')),
  TVM: l(() => import('./tools/TVM')),
  NOTE: l(() => import('./tools/NOTE')),
  GLOS: l(() => import('./tools/GLOS')),
  HELP: l(() => import('./tools/HELP')),
  SET: l(() => import('./tools/SET')),
};
