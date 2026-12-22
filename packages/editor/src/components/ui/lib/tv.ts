import { createTV } from "tailwind-variants/config";

/** `tv` for the recipes. It is told the system's token classes, so a variant's `text-xs`,
 * `shadow-none` or `rounded-control` replaces the base's value and nothing else. The type scale
 * sets the size only, so a font size never removes a line-height (Tailwind's own scale does). */
export const tv = createTV({
  twMergeConfig: {
    extend: {
      classGroups: {
        "font-size": ["text-2xs","text-xs","text-dense","text-sm","text-md","text-lg","text-xl"],
        "shadow": ["shadow-hairline","shadow-btn","shadow-card","shadow-raised","shadow-overlay"],
        "rounded": ["rounded-chip","rounded-control","rounded-card","rounded-window","rounded-pill","rounded-shape","rounded-shape-sm"],
        "ease": ["ease-out-strong","ease-in-out-strong","ease-move","ease-drawer","ease-link"],
        "duration": ["duration-fast","duration-base","duration-press","duration-tooltip","duration-popup","duration-reveal","duration-move","duration-slow","duration-enter","duration-stagger","duration-sweep"],
        "delay": ["delay-fast","delay-base","delay-press","delay-tooltip","delay-popup","delay-reveal","delay-move","delay-slow","delay-enter","delay-stagger","delay-sweep"],
        "z-index": ["z-popup","z-dialog","z-toast","z-tooltip"],
        "scale": ["scale-press","squeeze-press","scale-press-sm","squeeze-press-sm","scale-popup","squeeze-popup","scale-carousel-depth","squeeze-carousel-depth","scale-y-popup"],
        "animate": ["animate-fade-up","animate-fade-in","animate-pop-in"],
        "motion-colors": ["motion-colors-fast","motion-colors-base","motion-colors-slow","motion-colors-press","motion-colors-move","motion-colors-glide","motion-colors-reveal","motion-colors-popup","motion-colors-tooltip","motion-colors-enter","motion-colors-fast-out","motion-colors-base-out","motion-colors-slow-out"],
        "motion-opacity": ["motion-opacity-fast","motion-opacity-base","motion-opacity-slow","motion-opacity-press","motion-opacity-move","motion-opacity-glide","motion-opacity-reveal","motion-opacity-popup","motion-opacity-tooltip","motion-opacity-enter","motion-opacity-fast-out","motion-opacity-base-out","motion-opacity-slow-out"],
        "motion-shadow": ["motion-shadow-fast","motion-shadow-base","motion-shadow-slow","motion-shadow-press","motion-shadow-move","motion-shadow-glide","motion-shadow-reveal","motion-shadow-popup","motion-shadow-tooltip","motion-shadow-enter","motion-shadow-fast-out","motion-shadow-base-out","motion-shadow-slow-out"],
        "motion-transform": ["motion-transform-fast","motion-transform-base","motion-transform-slow","motion-transform-press","motion-transform-move","motion-transform-glide","motion-transform-reveal","motion-transform-popup","motion-transform-tooltip","motion-transform-enter","motion-transform-fast-out","motion-transform-base-out","motion-transform-slow-out"],
        "motion-filter": ["motion-filter-fast","motion-filter-base","motion-filter-slow","motion-filter-press","motion-filter-move","motion-filter-glide","motion-filter-reveal","motion-filter-popup","motion-filter-tooltip","motion-filter-enter","motion-filter-fast-out","motion-filter-base-out","motion-filter-slow-out"],
        "motion-size": ["motion-size-fast","motion-size-base","motion-size-slow","motion-size-press","motion-size-move","motion-size-glide","motion-size-reveal","motion-size-popup","motion-size-tooltip","motion-size-enter","motion-size-fast-out","motion-size-base-out","motion-size-slow-out"],
        "motion-radius": ["motion-radius-fast","motion-radius-base","motion-radius-slow","motion-radius-press","motion-radius-move","motion-radius-glide","motion-radius-reveal","motion-radius-popup","motion-radius-tooltip","motion-radius-enter","motion-radius-fast-out","motion-radius-base-out","motion-radius-slow-out"],
      },
    },
    override: { conflictingClassGroups: { "font-size": [] } },
  },
});

export type { VariantProps } from "tailwind-variants";
