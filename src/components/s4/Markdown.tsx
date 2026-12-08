import { compiler, RuleType, sanitizer, type MarkdownToJSX } from "markdown-to-jsx/react";
import { Fragment } from "react";
import styles from "./comments.module.css";

const mention = /((?<![\w@])@[\w-]+)/g;

const options: MarkdownToJSX.Options = {
  wrapper: null,
  forceBlock: true,
  disableParsingRawHTML: true,
  ignoreHTMLBlocks: true,
  overrides: {
    a: { props: { target: "_blank", rel: "noopener noreferrer nofollow" } },
    pre: { props: { tabIndex: 0 } },
  },
  sanitizer(value, tag, attribute) {
    const scheme = value.replace(/[\u0000-\u0020]/g, "").match(/^([^/?#:]+):/)?.[1];
    const allowed = tag === "a" ? /^(https?|mailto)$/i : /^https?$/i;
    return scheme && !allowed.test(scheme) ? null : sanitizer(value, tag, attribute);
  },
  renderRule(next, node, _renderChildren, state) {
    if (node.type !== RuleType.text || !node.text.includes("@")) return next();

    const parts = node.text.split(mention);
    if (parts.length === 1) return next();

    return (
      <Fragment key={state.key}>
        {parts.map((part, index) => index % 2 === 1 ? <strong key={index}>{part}</strong> : part)}
      </Fragment>
    );
  },
};

export default function Markdown({ source }: { source: string }) {
  return <div className={styles.markdown}>{compiler(source, options)}</div>;
}
