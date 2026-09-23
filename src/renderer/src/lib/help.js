import { createContext, useContext } from 'react'

/**
 * Lets any component open the Help tab at a given article, such as an (i)
 * button's "Learn more", without threading a callback through every screen.
 */
export const HelpContext = createContext({ openHelp: () => {} })

export const useHelp = () => useContext(HelpContext)
