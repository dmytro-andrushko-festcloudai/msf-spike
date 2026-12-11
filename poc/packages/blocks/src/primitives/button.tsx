import { useProduct, type ProductContext } from '../product/context';
import { Link } from '../link';
import { NodeStyles } from '../style/node-styles';
import { effectiveProps, styleOf } from '../style/style-of';
import { adaptiveClasses, refOf, type PrimitiveProps } from './shared';
import { AddToCartButton } from './add-to-cart-button';
import styles from './button.module.css';

const VARIANTS = ['primary', 'secondary', 'outline'] as const;
const SIZES = ['sm', 'md', 'lg'] as const;

export interface ButtonProps extends PrimitiveProps {
  label: string;
  href?: string;
  type?: string;
  product?: ProductContext;
}

export function Button({ id, label, href, type, product: pageProduct, editor, dragRef, ...props }: ButtonProps) {
  const product = useProduct() ?? pageProduct;
  const own = { id, ...props };
  if (type === 'addToCart' && !product) return null;
  const { className, atoms, custom } = styleOf('Button', own, { editor });
  const eff = effectiveProps('Button', own);
  const classes = [
    styles.button,
    ...adaptiveClasses(styles, eff, 'variant', 'primary', VARIANTS),
    ...adaptiveClasses(styles, eff, 'size', 'md', SIZES),
    className,
  ].join(' ');
  const ref = refOf(editor, dragRef);

  return (
    <>
      <NodeStyles atoms={atoms} custom={custom} editor={editor} />
      {type === 'addToCart' && product ? (
        <AddToCartButton className={classes} label={label} product={{ id: product.id, name: product.name, price: product.price, stock: product.stock }} editor={editor} />
      ) : type === 'submit' ? (
        <button className={classes} type="submit" ref={ref}>
          {label}
        </button>
      ) : (
        <Link className={classes} href={href} ref={ref}>
          {label}
        </Link>
      )}
    </>
  );
}
