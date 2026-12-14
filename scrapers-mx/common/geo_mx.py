"""Geografía de México para los scrapers (32 entidades federativas, nombres cortos oficiales).

El campo interno `location_district` del contrato con el sitio lleva el ESTADO (nombre de STATES).
Claves de las tablas: sin tildes, minúsculas (ver normalize.norm). Fuente: INEGI, catálogo de entidades.
"""
from __future__ import annotations

STATES = [
    "Aguascalientes", "Baja California", "Baja California Sur", "Campeche", "Chiapas", "Chihuahua",
    "Ciudad de México", "Coahuila", "Colima", "Durango", "Estado de México", "Guanajuato", "Guerrero",
    "Hidalgo", "Jalisco", "Michoacán", "Morelos", "Nayarit", "Nuevo León", "Oaxaca", "Puebla", "Querétaro",
    "Quintana Roo", "San Luis Potosí", "Sinaloa", "Sonora", "Tabasco", "Tamaulipas", "Tlaxcala",
    "Veracruz", "Yucatán", "Zacatecas",
]
DEFAULT_DISTRICT = "México"

STATE_ALIASES = {
    "cdmx": "Ciudad de México", "ciudad de mexico": "Ciudad de México", "distrito federal": "Ciudad de México",
    "df": "Ciudad de México", "d f": "Ciudad de México", "mexico df": "Ciudad de México",
    "estado de mexico": "Estado de México", "edomex": "Estado de México", "edo de mexico": "Estado de México",
    "edo mex": "Estado de México", "mexico state": "Estado de México",
    "coahuila de zaragoza": "Coahuila", "michoacan de ocampo": "Michoacán", "veracruz de ignacio de la llave": "Veracruz",
    "baja california norte": "Baja California", "bc": "Baja California", "bcs": "Baja California Sur",
    "nl": "Nuevo León", "qroo": "Quintana Roo", "q roo": "Quintana Roo", "slp": "San Luis Potosí",
    "ags": "Aguascalientes", "gto": "Guanajuato", "jal": "Jalisco", "yuc": "Yucatán", "qro": "Querétaro",
    "chih": "Chihuahua", "tamps": "Tamaulipas", "son": "Sonora", "sin": "Sinaloa", "oax": "Oaxaca",
    "chis": "Chiapas", "gro": "Guerrero", "mich": "Michoacán", "pue": "Puebla", "ver": "Veracruz",
}

# Ciudades y zonas -> estado (claves sin tildes)
CITY_TO_STATE = {
    "ciudad de mexico": "Ciudad de México", "coyoacan": "Ciudad de México", "iztapalapa": "Ciudad de México",
    "tlalpan": "Ciudad de México", "benito juarez": "Ciudad de México", "cuauhtemoc": "Ciudad de México",
    "miguel hidalgo": "Ciudad de México", "polanco": "Ciudad de México", "azcapotzalco": "Ciudad de México",
    "gustavo a madero": "Ciudad de México", "xochimilco": "Ciudad de México", "venustiano carranza": "Ciudad de México",
    "alvaro obregon": "Ciudad de México", "magdalena contreras": "Ciudad de México", "iztacalco": "Ciudad de México",
    "tlahuac": "Ciudad de México", "milpa alta": "Ciudad de México", "cuajimalpa": "Ciudad de México",
    "interlomas": "Estado de México", "naucalpan": "Estado de México", "tlalnepantla": "Estado de México",
    "ecatepec": "Estado de México", "nezahualcoyotl": "Estado de México", "toluca": "Estado de México",
    "metepec": "Estado de México", "texcoco": "Estado de México", "atizapan": "Estado de México",
    "huixquilucan": "Estado de México", "cuautitlan izcalli": "Estado de México", "chalco": "Estado de México",
    "guadalajara": "Jalisco", "zapopan": "Jalisco", "tlaquepaque": "Jalisco", "tonala": "Jalisco",
    "puerto vallarta": "Jalisco", "tlajomulco": "Jalisco",
    "monterrey": "Nuevo León", "san pedro garza garcia": "Nuevo León", "san nicolas de los garza": "Nuevo León",
    "guadalupe": "Nuevo León", "apodaca": "Nuevo León", "santa catarina": "Nuevo León", "escobedo": "Nuevo León",
    "puebla": "Puebla", "angelopolis": "Puebla", "tehuacan": "Puebla", "cholula": "Puebla",
    "tijuana": "Baja California", "mexicali": "Baja California", "ensenada": "Baja California", "tecate": "Baja California",
    "leon": "Guanajuato", "irapuato": "Guanajuato", "celaya": "Guanajuato", "guanajuato": "Guanajuato",
    "salamanca": "Guanajuato", "silao": "Guanajuato", "queretaro": "Querétaro", "san juan del rio": "Querétaro",
    "merida": "Yucatán", "progreso": "Yucatán", "valladolid": "Yucatán",
    "cancun": "Quintana Roo", "playa del carmen": "Quintana Roo", "chetumal": "Quintana Roo", "cozumel": "Quintana Roo",
    "tulum": "Quintana Roo", "ciudad juarez": "Chihuahua", "juarez": "Chihuahua", "chihuahua": "Chihuahua",
    "cuauhtemoc chihuahua": "Chihuahua", "saltillo": "Coahuila", "torreon": "Coahuila", "monclova": "Coahuila",
    "aguascalientes": "Aguascalientes", "san luis potosi": "San Luis Potosí", "ciudad valles": "San Luis Potosí",
    "veracruz": "Veracruz", "xalapa": "Veracruz", "coatzacoalcos": "Veracruz", "minatitlan": "Veracruz",
    "orizaba": "Veracruz", "cordoba": "Veracruz", "poza rica": "Veracruz", "tuxpan": "Veracruz", "boca del rio": "Veracruz",
    "oaxaca": "Oaxaca", "oaxaca de juarez": "Oaxaca", "salina cruz": "Oaxaca", "tuxtla gutierrez": "Chiapas",
    "tapachula": "Chiapas", "san cristobal de las casas": "Chiapas", "villahermosa": "Tabasco",
    "culiacan": "Sinaloa", "mazatlan": "Sinaloa", "los mochis": "Sinaloa", "hermosillo": "Sonora",
    "ciudad obregon": "Sonora", "nogales": "Sonora", "la paz": "Baja California Sur", "los cabos": "Baja California Sur",
    "cabo san lucas": "Baja California Sur", "san jose del cabo": "Baja California Sur", "tampico": "Tamaulipas",
    "reynosa": "Tamaulipas", "matamoros": "Tamaulipas", "nuevo laredo": "Tamaulipas", "ciudad victoria": "Tamaulipas",
    "morelia": "Michoacán", "uruapan": "Michoacán", "zamora": "Michoacán", "cuernavaca": "Morelos",
    "pachuca": "Hidalgo", "tlaxcala": "Tlaxcala", "zacatecas": "Zacatecas", "fresnillo": "Zacatecas",
    "durango": "Durango", "gomez palacio": "Durango", "colima": "Colima", "manzanillo": "Colima",
    "tepic": "Nayarit", "campeche": "Campeche", "ciudad del carmen": "Campeche", "acapulco": "Guerrero",
    "chilpancingo": "Guerrero", "zihuatanejo": "Guerrero", "iguala": "Guerrero",
}
