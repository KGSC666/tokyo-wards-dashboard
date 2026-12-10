declare const process: { env: { WIDGETS_URL: string } };

/** CSS Modules：import classes from './X.module.css' */
declare module '*.module.css' {
    const classes: Readonly<Record<string, string>>;
    export default classes;
}

declare module '*.css';
