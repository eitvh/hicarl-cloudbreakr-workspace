import Image from "next/image";

export function WorkspaceBrand() {
  return (
    <div className="partners">
      <strong>
        <Image src="/brand/hicarl.svg" alt="" width={36} height={36} priority />
        <span>hicarl<b>.</b></span>
      </strong>
      <span className="brand-cross" aria-label="in collaboration with">×</span>
      <span className="cloud-brand">
        <Image src="/brand/cloudbreakr-symbol.png" alt="" width={36} height={36} priority />
        cloudbreakr
      </span>
    </div>
  );
}

export function PanelBrand() {
  return (
    <div className="panel-brand">
      <Image src="/brand/hicarl.svg" width={32} height={32} alt="" />
      <strong>hicarl<b>.</b></strong>
      <span>×</span>
      <Image src="/brand/cloudbreakr-symbol.png" width={28} height={28} alt="" />
      <strong className="cloud-name">cloudbreakr</strong>
    </div>
  );
}

export function PanelWaves() {
  return (
    <svg className="panel-waves" viewBox="0 0 400 64" preserveAspectRatio="none" aria-hidden="true">
      <path fill="#b9aa98" d="M0 17 Q100 44 200 17 T400 17 T600 17 T800 17 V64 H0Z" />
      <path fill="#f7b419" d="M0 28 Q100 -6 200 28 T400 28 T600 28 T800 28 V64 H0Z" />
      <path fill="#f0841b" d="M0 34 Q100 62 200 34 T400 34 T600 34 T800 34 V64 H0Z" />
      <path fill="#625b53" d="M0 39 Q100 4 200 39 T400 39 T600 39 T800 39 V64 H0Z" />
      <path fill="#302e2c" d="M0 46 Q100 74 200 46 T400 46 T600 46 T800 46 V64 H0Z" />
    </svg>
  );
}
